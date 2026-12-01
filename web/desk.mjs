import Container from '/pde/desk/di/esm.js';
import * as resourceApplication from '/own/application.mjs';
import {connectDeskRuntime} from './runtime-client.mjs';
import {createDeskCapabilities} from './capabilities.mjs';
import {createDeskBootstrapResponder} from './bootstrap.mjs';
import {createReadinessGate} from './readiness.mjs';
import {validateResourceComposition} from './resource-composition.mjs';
import {createDocumentLifecycle} from './document-lifecycle.mjs';
import {resolveOfficeContext} from './office-context.mjs';
import config from './desk-config.mjs';
const {adapters, defaultExposition, presentation} = resourceApplication;
/** @type {any} */ let application;
/** @type {any} */ let router;
/** @type {any} */ let presentationWindow;
/** @type {any} */ let applicationPresentation;
let deskReady = false;
let startupStage = 'loading browser components';
const bootstrapResponder=createDeskBootstrapResponder({windowObject:window,trustedOfficeOrigins:config.trustedOfficeOrigins});
/** @type {{status:'initializing'|'available'|'initialization-failed'|'another-runtime-owner'|'unavailable'}} */
let dashboardLifecycle = {status:'initializing'};
const lifecycle = createDocumentLifecycle(window, {
    onRetire:() => {dashboardLifecycle = {status:'initialization-failed'};bootstrapResponder.close();},
    onBfcacheRestore:() => window.__pdeDeskFail?.('lifecycle'),
});
/** @type {any} */ let runtimeClient;
function remoteApplication() {
    const desk = {
        get deskId(){return runtimeClient?.getState()?.installation?.id;},
        get publicJwk(){return runtimeClient?.getState()?.installation?.publicKey;},
        snapshot(){return runtimeClient?.getState()?.snapshot;},
        listConsumerPolicies(){return runtimeClient?.getState()?.consumerPolicies ?? [];},
        /** @param {JsonWebKey} publicJwk @param {any} options */
        trustGate(publicJwk,options){return runtimeClient.request('approveGateKey',{publicJwk,options,confirmed:true})
            .then((/** @type {{gate:string}} */ result)=>result.gate);},
        removeGate(/** @type {string} */ gate){return runtimeClient.request('removeGateTrust',{gate,confirmed:true});},
        detach(/** @type {string} */ office, /** @type {{expectedRelationshipRevision:number}} */ guard){
            const relationshipRevision=guard?.expectedRelationshipRevision;
            if(!Number.isSafeInteger(relationshipRevision)||relationshipRevision<0)throw Error('Office attachment revision is required');
            return runtimeClient.request('removeOfficeAttachment',{office,relationshipRevision,confirmed:true});
        },
        /** @param {any} context @param {string[]} expected @param {string[]} operationCodes */
        updateConsumerPolicy(context,expected,operationCodes){return runtimeClient.request('saveLocalPolicy',
            {context,expectedPolicy:expected,operationCodes});},
        /** @param {any} context @param {any} [options] */
        removeConsumer(context,options={}){return runtimeClient.request('removeConsumer',{context,...options});},
    };
    return {desk,resetDeskInstallation(/** @type {any} */ options){return runtimeClient.resetDeskInstallation(options);}};
}
const capabilities = createDeskCapabilities({getLifecycle:() => dashboardLifecycle, getApplication:() => application,
    getAdapters:() => adapters, getPresentationWindow:() => presentationWindow,
    trustedOfficeOrigins:config.trustedOfficeOrigins, windowObject:window, presentation,
    getPresentation:() => applicationPresentation, settingsState:{mounted:false, mounting:false}});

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
    const standalone=window.parent===window;
    startupStage = 'validating Resource composition';
    try {
        validateResourceComposition(resourceApplication,{presentationRequired:standalone});
    } catch (error) {
        reportInitializationFailure(startupStage, error);
        window.__pdeDeskFail?.('composition');
        return;
    }
    const container = new Container({namespaces: [
        {prefix:'Pde_Desk_Web_', target:new URL('/pde/desk/src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Web_Browser_', target:new URL('/pde/desk/', import.meta.url).href, defaultExt:'.mjs'},
    ]});
    startupStage = 'connecting to Desk SharedWorker Runtime';
    try {
        if (lifecycle.retired) return;
        runtimeClient = await lifecycle.acquire(async() => {
            const client=await connectDeskRuntime({adapters,defaultExposition,onState:state=>{
                dashboardLifecycle={status:state.status==='available'?'available':state.status==='initializing'?'initializing':'unavailable'};
                applicationPresentation?.refreshDashboard?.();
            }});
            const relay=(/** @type {MessageEvent} */ event)=>client.forwardOfficeMessage(event,window.parent,config.trustedOfficeOrigins);
            window.addEventListener('message',relay);
            return Object.freeze({...client,close(){window.removeEventListener('message',relay);client.close();}});
        });
        if (lifecycle.retired) return;
        application=remoteApplication();
    } catch (error) {
        if (lifecycle.retired) return;
        reportInitializationFailure(startupStage, error);
        throw Object.assign(Error('Desk SharedWorker Runtime is unavailable'), {deskFailure:'runtime'});
    }
    dashboardLifecycle = {status:'available'};
    bootstrapResponder.runtimeReady(application.desk.deskId);
    if(!standalone){
        // The embedded document owns execution and its exact parent channel only.
        // The standalone document owns all visible Resource routes and UI.
        return;
    }
    const readiness = createReadinessGate(() => {
        if (lifecycle.retired) return;
        deskReady = true;
        window.__pdeDeskReady?.('desk');
    });
    readiness.runtimeReady();
    let resourcePresentationReady=false,resourceMountComplete=false;
    const reportPresentationReady=()=>{if(resourcePresentationReady&&resourceMountComplete)readiness.presentationReady();};
    const officeContext=resolveOfficeContext({search:window.location.search,attachments:application.desk.snapshot().attachments});
    if(standalone&&officeContext.status!=='available'){
        window.__pdeDeskFail?.(officeContext.status==='invalid'?'office-context-invalid':'office-context-unavailable');
        return;
    }
    try {
        const createDeskRouter = await container.get('Pde_Desk_Web_Browser_router__createDeskRouter');
        if (lifecycle.retired) return;
        startupStage = 'starting Desk router';
        router = lifecycle.track(createDeskRouter({changed:(/** @type {{route:string}} */ change) => {
            const {route}=change;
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
        applicationPresentation = presentation.mount({document, container:mount, capabilities, route:router.state.route,officeContext,
            ready:() => {resourcePresentationReady=true;reportPresentationReady();}});
        if (typeof applicationPresentation?.render !== 'function')
            throw Error('Resource presentation mount must return a route renderer');
        applicationPresentation.refreshDashboard?.();
        readiness.mountComplete();
        resourceMountComplete=true;
        reportPresentationReady();
    } catch (error) {
        if (lifecycle.retired) return;
        startupStage = 'starting Resource presentation';
        reportInitializationFailure(startupStage, error);
        throw Object.assign(Error('Resource presentation initialization failed'), {deskFailure:'presentation'});
    }
}

export {startDesk};

export const __deps__ = Object.freeze({startDesk:Object.freeze({})});
