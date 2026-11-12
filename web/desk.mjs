import Container from '@teqfw/di';
import * as resourceApplication from './resource-application.mjs';
import {connectOwnerBroker} from './owner-broker.mjs';
import {createDashboardReader} from './dashboard.mjs';
import {applyAdminAvailability, getAdminAvailability} from './admin-availability.mjs';
import config from './desk-config.mjs';
const {adapters, defaultExposition, presentation} = resourceApplication;

/** @param {string} id @returns {HTMLElement} */
const requiredElement = id => {
    const element = document.getElementById(id);
    if (!element) throw Error(`Required Desk element #${id} is missing`);
    return element;
};
const status = requiredElement('status');
const details = requiredElement('installation');
const publicKey = /** @type {HTMLTextAreaElement} */ (requiredElement('public-key'));
const title = requiredElement('title');
/** @type {any} */ let application;
/** @type {any} */ let router;
/** @type {any} */ let presentationWindow;
let resourceSettingsMounted = false;
/** @type {any} */ let applicationPresentation;
let adminActionsReady = false;
let startupStage = 'loading browser components';
/** @type {{status:'initializing'|'available'|'initialization-failed'|'another-runtime-owner'|'unavailable'}} */
let dashboardLifecycle = {status:'initializing'};
const ownerBroker = connectOwnerBroker();
const readDashboard = createDashboardReader({getLifecycle:() => dashboardLifecycle,
    getApplication:() => application, getAdapters:() => adapters});
function renderAdminAvailability() {
    const standalone = sensitive();
    applyAdminAvailability({
        trust:/** @type {HTMLButtonElement} */ (requiredElement('trust-gate')),
        policy:/** @type {HTMLButtonElement} */ (requiredElement('policy')),
        reset:/** @type {HTMLButtonElement} */ (requiredElement('renew-presentation')),
        trustReason:requiredElement('trust-gate-availability'),
        policyReason:requiredElement('policy-availability'),
        resetReason:requiredElement('renew-presentation-availability'),
    }, getAdminAvailability({lifecycle:dashboardLifecycle.status, actionsReady:adminActionsReady, standalone,
        presentationEligible:Boolean(!standalone && presentationWindow?.documentToken && config.trustedOfficeOrigins.length)}));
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
function renderInstallationDiagnostics() {
    if (!application) return;
    details.textContent = application.desk.deskId;
    publicKey.value = JSON.stringify(application.desk.publicJwk);
}
function renderResourceSettings(route = router.state.route) {
    if (!application || resourceSettingsMounted || route !== '/settings') return;
    const container = requiredElement('resource-settings');
    container.replaceChildren();
    resourceSettingsMounted = true;
    try {
        presentation?.settings?.({container, document,
            operations:adapters.flatMap((/** @type {any} */ adapter) => adapter.operations.map((/** @type {any} */ operation) =>
                ({code:operation.code, definition:operation.definition}))),
            observations:{source:'unavailable', observedAt:'', window:'', certainty:'unavailable', entries:[]},
            commands:[], commandResults:[]});
    } catch (error) {
        const message = document.createElement('p');
        message.setAttribute('role', 'alert');
        message.textContent = `Resource settings could not be displayed: ${error instanceof Error ? error.message : String(error)}`;
        container.replaceChildren(message);
    }
    applicationPresentation?.settingsReady?.();
}
const sensitive = () => window.parent === window;
/** @param {{office:string;desk:string;origin:string;publicJwk:JsonWebKey;continuity:string}} input */
const approveAttachment = async ({office, desk, origin, publicJwk, continuity}) => {
    // Embedded confirmation is restricted by the deployment's frame-ancestors allowlist.
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(publicJwk.x)));
    const fingerprint = [...digest.slice(0, 8)].map(byte => byte.toString(16).padStart(2, '0')).join(':');
    return window.confirm(`Attach this Desk as ${desk} to Office ${office} at ${origin}?\nOffice key: ${fingerprint}\nKey continuity: ${continuity}`);
};
async function start() {
    title.textContent = presentation?.branding?.title ?? 'PDE Desk';
    const container = new Container({namespaces: [
        {prefix:'Pde_Desk_Web_', target:new URL('/src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Web_Browser_', target:new URL('/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Core_', target:new URL('/core/src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Wire_', target:new URL('/wire/src/', import.meta.url).href, defaultExt:'.mjs'},
    ]});
    const createDeskRouter = await container.get('Pde_Desk_Web_Browser_router__createDeskRouter');
    const connectPresentationWindow = await container.get('Pde_Desk_Web_Browser_presentation__connectPresentationWindow');
    const routes = await container.get('Pde_Desk_Web_Browser_router__deskRoutes');
    startupStage = 'starting Desk router';
    router = createDeskRouter({changed: (/** @type {{route:string}} */ {route}) => {
        if (applicationPresentation) applicationPresentation.render({route});
        else for (const view of document.querySelectorAll('[data-route-view]')) {
            const panel = /** @type {HTMLElement} */ (view);
            panel.hidden = panel.dataset.routeView !== route;
        }
        renderResourceSettings(route);
    }});
    router.start();
    if (typeof presentation?.mount === 'function') {
        const container = requiredElement('desk-app');
        const routeViews = Object.fromEntries([...document.querySelectorAll('[data-route-view]')]
            .map(view => /** @type {HTMLElement} */ (view))
            .map(view => [view.dataset.routeView, view]));
        applicationPresentation = presentation.mount({document, container, routeViews, dashboard:{read:readDashboard}});
        if (typeof applicationPresentation?.render !== 'function')
            throw Error('Resource presentation mount must return a route renderer');
        applicationPresentation.render({route:router.state.route});
    }
    startupStage = 'initializing Desk installation and attachment listener';
    const composition = await container.get('Pde_Desk_Web_Application$');
    application = await composition.start({adapters, defaultExposition, trustedOfficeOrigins: config.trustedOfficeOrigins,
        approveAttachment, announceAvailability:false});
    dashboardLifecycle = {status:'available'};
    if (ownerBroker) {
        try {
            await ownerBroker.register(crypto.randomUUID());
        } catch (error) {
            reportInitializationFailure('registering SharedWorker owner discovery', error);
        }
    }
    renderInstallationDiagnostics();
    applicationPresentation?.refreshDashboard?.();
    renderResourceSettings();
    status.textContent = 'Desk is available. Attachments, Gate trust and local Policies are configured independently.';
    startupStage = 'registering Presentation listener';
    try {
        presentationWindow = connectPresentationWindow({router, routes, deskId:application.desk.deskId,
            trustedOfficeOrigins:config.trustedOfficeOrigins, changed:(/** @type {any} */ event) => {
                if (event.type === 'ready') status.textContent = 'Presentation discovered. Attachment and Gate connection remain independent.';
            }});
    } catch (error) {
        // Invalid/legacy HTTP embedding configuration disables only presentation;
        // it must not prevent standalone or local Desk administration startup.
        presentationWindow = Object.freeze({documentToken:null,renewChannel:()=>false,close() {}});
        status.textContent = 'Desk is available. Presentation is unavailable. See the browser Console for details.';
        reportInitializationFailure(startupStage, error);
    }
    const renewPresentation = /** @type {HTMLButtonElement} */ (requiredElement('renew-presentation'));
    renewPresentation.onclick = () => {
        if (!presentationWindow.renewChannel()) return;
        status.textContent = 'Presentation channel reset. Choose Renew in Office to rediscover; Desk services and installation remain running.';
    };
    application.announceAvailability();
    requiredElement('trust-gate').onclick = async () => {
        try {
            if (!sensitive()) throw Error('Open the Desk directly to approve Gate trust');
            const jwk = JSON.parse((/** @type {HTMLTextAreaElement} */ (requiredElement('gate-key'))).value);
            if (!window.confirm('Approve this independently verified Gate public key?')) return;
            await application.desk.trustGate(jwk); status.textContent = 'Gate key approved locally.'; renderInstallationDiagnostics();
        } catch (error) {status.textContent = /** @type {any} */ (error).message;}
    };
    requiredElement('policy').onclick = async () => {
        try {
            if (!sensitive()) throw Error('Open the Desk directly to change Policies');
            const context = JSON.parse((/** @type {HTMLTextAreaElement} */ (requiredElement('policy-context'))).value);
            const codes = (/** @type {HTMLInputElement} */ (requiredElement('policy-codes'))).value.split(',').map(x => x.trim()).filter(Boolean);
            await application.desk.setPolicy(context, codes); renderInstallationDiagnostics(); status.textContent = 'Desk Policy saved.';
        } catch (error) {status.textContent = /** @type {any} */ (error).message;}
    };
    adminActionsReady = true;
    renderAdminAvailability();
    window.addEventListener('pagehide', () => {presentationWindow.close(); ownerBroker?.close(); application.close(); router.close();}, {once: true});
}
function showAlreadyRunning() {
    status.textContent = 'This Desk is already running in another tab or PDE Office. A second instance was not started. Return to the existing application.';
    renderAdminAvailability();
}
async function connectToExistingOwner() {
    dashboardLifecycle = {status:'another-runtime-owner'};
    renderAdminAvailability();
    applicationPresentation?.refreshDashboard?.();
    if (!ownerBroker) { showAlreadyRunning(); return; }
    const broker = ownerBroker;
    try {
        const discovered = await broker.discover();
        if (!discovered?.runtimeId) { showAlreadyRunning(); return; }
        status.textContent = 'Desk Runtime Owner found. Confirming a direct broker connection…';
        const runtimeId = await broker.ping();
        if (runtimeId !== discovered.runtimeId) { showAlreadyRunning(); return; }
        status.textContent = `Connected to Desk Runtime Owner ${runtimeId.slice(0, 8)}. This document did not start another Desk Core.`;
        broker.onState(message => {
            if (message?.type === 'disconnected')
                status.textContent = 'Desk Runtime Owner disconnected. This document remains a view and did not take ownership.';
        });
        window.addEventListener('pagehide', () => broker.close(), {once:true});
    } catch {
        showAlreadyRunning();
    }
}
void start().catch(async error => {
    presentationWindow?.close(); application?.close(); router?.close();
    reportInitializationFailure(startupStage, error);
    const ownershipConflict = error instanceof Error &&
        /** @type {Error & {code?:string}} */ (error).code === 'DESK_ALREADY_RUNNING';
    dashboardLifecycle = {status:ownershipConflict ? 'another-runtime-owner' : 'initialization-failed'};
    renderAdminAvailability();
    applicationPresentation?.refreshDashboard?.();
    if (ownershipConflict && ownerBroker) {
        await connectToExistingOwner();
    } else {
        showAlreadyRunning();
        if (!ownershipConflict) status.textContent = 'Desk initialization failed. See the browser Console for details.';
        ownerBroker?.close();
    }
});
