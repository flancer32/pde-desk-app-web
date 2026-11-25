import Container from '/pde/desk/di/esm.js';
import * as resourceApplication from '/own/application.mjs';
import {connectOwnerBroker} from './owner-broker.mjs';
import {createDeskCapabilities} from './capabilities.mjs';
import {createReadinessGate} from './readiness.mjs';
import {validateResourceComposition} from './resource-composition.mjs';
import {createDocumentLifecycle} from './document-lifecycle.mjs';
import config from './desk-config.mjs';
const {adapters, defaultExposition, presentation} = resourceApplication;
/** @type {any} */ let application;
/** @type {any} */ let router;
/** @type {any} */ let presentationWindow;
/** @type {any} */ let applicationPresentation;
let deskReady = false;
let startupStage = 'loading browser components';
/** @type {{status:'initializing'|'available'|'initialization-failed'|'another-runtime-owner'|'unavailable'}} */
let dashboardLifecycle = {status:'initializing'};
const lifecycle = createDocumentLifecycle(window, {
    onRetire:() => {dashboardLifecycle = {status:'initialization-failed'};},
    onBfcacheRestore:() => window.__pdeDeskFail?.('lifecycle'),
});
const ownerBroker = lifecycle.track(connectOwnerBroker());
const capabilities = createDeskCapabilities({getLifecycle:() => dashboardLifecycle, getApplication:() => application,
    getAdapters:() => adapters, getPresentationWindow:() => presentationWindow,
    trustedOfficeOrigins:config.trustedOfficeOrigins, windowObject:window, presentation,
    getPresentation:() => applicationPresentation, settingsState:{mounted:false, mounting:false}});

async function connectToExistingOwner() {
    dashboardLifecycle = {status:'another-runtime-owner'};
    if (!ownerBroker) {
        window.__pdeDeskFail?.('owner-unavailable');
        return;
    }
    const broker = ownerBroker;
    let verified = false, disconnected = false;
    broker.onState(message => {
        if (message?.type !== 'disconnected') return;
        disconnected = true;
        if (verified) window.__pdeDeskOwner?.('disconnected');
    });
    try {
        const discovered = await broker.discover();
        if (lifecycle.retired) return;
        if (!discovered?.runtimeId) {
            lifecycle.close(broker);
            window.__pdeDeskFail?.('owner-not-found');
            return;
        }
        const loadingStatus = document.getElementById('desk-loading-status');
        if (loadingStatus) loadingStatus.textContent = 'Desk Runtime Owner found. Verifying its availability…';
        const runtimeId = await broker.ping();
        if (lifecycle.retired) return;
        if (disconnected || !runtimeId || runtimeId !== discovered.runtimeId) throw Error('Desk Runtime Owner verification failed');
        verified = true;
        window.__pdeDeskOwner?.('verified', runtimeId);
    } catch {
        if (lifecycle.retired) return;
        lifecycle.close(broker);
        window.__pdeDeskFail?.('owner-unavailable');
    }
}

/** @param {string} stage @param {unknown} error */
function reportInitializationFailure(stage, error) {
    const name = error instanceof Error && /^[A-Za-z][A-Za-z0-9]*Error$/.test(error.name) ? error.name : 'Error';
    const message = (error instanceof Error ? error.message : String(error))
        .replace(/(authorization|access[_ -]?token|password|secret|private[_ -]?key|credential|jwk)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]')
        .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[redacted]')
        .slice(0, 300);
    console.error(`[PDE Desk] Browser initialization failed during ${stage}: ${name}: ${message}`);
}

async function startDesk() {
    startupStage = 'validating Resource composition';
    try {
        validateResourceComposition(resourceApplication);
    } catch (error) {
        reportInitializationFailure(startupStage, error);
        window.__pdeDeskFail?.('composition');
        return;
    }
    const container = new Container({namespaces: [
        {prefix:'Pde_Desk_Web_', target:new URL('/pde/desk/src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Web_Browser_', target:new URL('/pde/desk/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Core_', target:new URL('/pde/desk/core/src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Wire_', target:new URL('/pde/desk/wire/src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'TeqFw_Log_', target:new URL('/pde/desk/log/', import.meta.url).href, defaultExt:'.mjs'},
    ]});
    startupStage = 'initializing Desk installation and attachment listener';
    try {
        if (lifecycle.retired) return;
        startupStage = 'loading Desk log policy';
        const logger=await container.get('TeqFw_Log_Provider$');
        // @ts-expect-error The Desk host serves this policy module at runtime.
        const {default:logPolicyRules}=await import('/pde/desk/log-policy.mjs');
        logger.policy.setRules(logPolicyRules);
        startupStage = 'initializing Desk installation and attachment listener';
        const composition = await container.get('Pde_Desk_Web_Application$');
        if (lifecycle.retired) return;
        application = await lifecycle.acquire(() => composition.start({adapters, defaultExposition, trustedOfficeOrigins:config.trustedOfficeOrigins,
            approveAttachment:capabilities.requestOfficeAttachmentApproval, announceAvailability:false}));
        if (lifecycle.retired) return;
    } catch (error) {
        if (lifecycle.retired) return;
        const owner = error instanceof Error && /** @type {Error & {code?:string}} */ (error).code === 'DESK_ALREADY_RUNNING';
        reportInitializationFailure(startupStage, error);
        if (owner) {
            await connectToExistingOwner();
            return;
        }
        lifecycle.close(ownerBroker);
        throw Object.assign(Error('Desk Runtime initialization failed'), {deskFailure:'runtime'});
    }
    dashboardLifecycle = {status:'available'};
    let presentationListenerReady = false;
    const readiness = createReadinessGate(() => {
        if (lifecycle.retired) {
            return;
        }
        if (window.parent !== window && !presentationListenerReady)
            throw Object.assign(Error('Desk Presentation listener is unavailable in this embedded document'), {deskFailure:'presentation'});
        application.announceAvailability();
        deskReady = true;
        window.__pdeDeskReady?.('desk');
    });
    readiness.runtimeReady();
    if (ownerBroker) {
        void ownerBroker.register(crypto.randomUUID()).catch(error => {
            reportInitializationFailure('registering SharedWorker owner discovery', error);
        });
    }
    try {
        const createDeskRouter = await container.get('Pde_Desk_Web_Browser_router__createDeskRouter');
        const connectPresentationWindow = await container.get('Pde_Desk_Web_Browser_presentation__connectPresentationWindow');
        const routes = await container.get('Pde_Desk_Web_Browser_router__deskRoutes');
        if (lifecycle.retired) return;
        startupStage = 'starting Desk router';
        router = lifecycle.track(createDeskRouter({changed:({route}) => {
            try {
                applicationPresentation?.render({route});
            } catch (error) {
                reportInitializationFailure('rendering Resource route', error);
                if (deskReady) window.__pdeDeskFail?.('presentation-late');
                throw error;
            }
        }}));
        router.start();
        if (typeof presentation?.mount !== 'function') throw Error('Resource application has no presentation mount');
        const mount = document.getElementById('desk-app');
        if (!mount) throw Error('Resource application mount point is missing');
        applicationPresentation = presentation.mount({document, container:mount, capabilities, route:router.state.route,
            ready:() => readiness.presentationReady()});
        if (typeof applicationPresentation?.render !== 'function')
            throw Error('Resource presentation mount must return a route renderer');
        startupStage = 'registering Presentation listener';
        try {
            presentationWindow = lifecycle.track(connectPresentationWindow({router, routes, deskId:application.desk.deskId,
                trustedOfficeOrigins:config.trustedOfficeOrigins, changed:event => {
                    if (event.type === 'ready') applicationPresentation?.presentationChanged?.(event);
                }}));
            presentationListenerReady = true;
        } catch (error) {
            if (window.parent !== window) throw error;
            presentationWindow = Object.freeze({documentToken:null,renewChannel:() => false,close() {}});
            reportInitializationFailure(startupStage, error);
        }
        applicationPresentation.refreshDashboard?.();
        readiness.mountComplete();
    } catch (error) {
        if (lifecycle.retired) return;
        startupStage = 'starting Resource presentation';
        reportInitializationFailure(startupStage, error);
        throw Object.assign(Error('Resource presentation initialization failed'), {deskFailure:'presentation'});
    }
}

export {startDesk};

export const __deps__ = Object.freeze({startDesk:Object.freeze({})});
