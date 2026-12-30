import Container from '/pde/desk/di/esm.js';
import * as resourceApplication from '/own/application.mjs';
import {createDeskBootstrapResponder} from './bootstrap.mjs';
import {createReadinessGate} from './readiness.mjs';
import {validateResourceComposition} from './resource-composition.mjs';
import {createDocumentLifecycle} from './document-lifecycle.mjs';
import {createOfficeContextReloadGuard} from './officeContext.mjs';
import config from './desk-config.mjs';
const {adapters, defaultExposition} = resourceApplication;
/** @type {any} */ let boundDiagnosticProvider=null;
/** @type {boolean} */ let diagnosticLoggerDisabled=false;
/** @type {{source:string;level:'info'|'warn'|'error';message:string;data:any}[]} */ const pendingDiagnosticRecords=[];
/** @param {string} source @param {'info'|'warn'|'error'} level @param {string} message @param {any} data */
function writeDiagnostic(source,level,message,data) {
    if(boundDiagnosticProvider){try {boundDiagnosticProvider.forSource(source)[level](message,data);} catch {}return;}
    if(!diagnosticLoggerDisabled&&pendingDiagnosticRecords.length<64)pendingDiagnosticRecords.push({source,level,message,data});
}
/** @param {string} source */
function createDeferredSourceLogger(source) {
    /** @type {{info:(message:string,data?:any)=>void;warn:(message:string,data?:any)=>void;error:(message:string,data?:any)=>void}} */
    const logger={info:(message,data)=>writeDiagnostic(source,'info',message,data),
        warn:(message,data)=>writeDiagnostic(source,'warn',message,data),
        error:(message,data)=>writeDiagnostic(source,'error',message,data)};
    return Object.freeze(logger);
}
const sourceLoggers=new Map();
/** @type {{forSource:(source:string)=>{info:(message:string,data?:any)=>void;warn:(message:string,data?:any)=>void;error:(message:string,data?:any)=>void}}} */
const diagnosticLogger=Object.freeze({forSource(source) {
    if(!sourceLoggers.has(source))sourceLoggers.set(source,createDeferredSourceLogger(source));
    return sourceLoggers.get(source);
}});
const diagnosticLog=diagnosticLogger.forSource('Pde_Desk_Web_Document');
/** @type {any} */ let application;
/** @type {any} */ let router;
/** @type {any} */ let applicationPresentation;
/** @type {any} */ let capabilities;
let deskReady = false;
let startupStage = 'loading browser components';
const bootstrapResponder=createDeskBootstrapResponder({windowObject:window,trustedOfficeOrigins:config.trustedOfficeOrigins,logger:diagnosticLog});
/** @type {{status:'initializing'|'available'|'initialization-failed'|'another-runtime-owner'|'unavailable'}} */
let dashboardLifecycle = {status:'initializing'};
const lifecycle = createDocumentLifecycle(window, {
    onRetire:() => {dashboardLifecycle = {status:'initialization-failed'};bootstrapResponder.close();},
    onBfcacheRestore:() => {
        if (window.parent === window) window.location.reload();
        else window.__pdeDeskFail?.('lifecycle');
    },
});
/** @type {any} */ let runtimeClient;
function remoteApplication() {
    const desk = {
        get deskId(){return runtimeClient?.getState()?.installation?.id;},
        get publicJwk(){return runtimeClient?.getState()?.installation?.publicKey;},
        snapshot(){return runtimeClient?.getState()?.snapshot;},
        /** @param {string} office @param {string[]} codes @param {string[]} expected @param {number} expectedRelationshipRevision */
        setDefaultExposition(office,codes,expected,expectedRelationshipRevision){return runtimeClient.request('saveDefaultExposition',
            {office,codes,expected,expectedRelationshipRevision,confirmed:true});},
        readDiagnostics(){return runtimeClient.request('readLocalDiagnostics');},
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
        /** @param {any} context @param {string[]} expected @param {string[]} operationCodes @param {number} expectedRelationshipRevision */
        updateConsumerPolicy(context,expected,operationCodes,expectedRelationshipRevision){return runtimeClient.request('saveLocalPolicy',
            {context,expectedPolicy:expected,operationCodes,expectedRelationshipRevision});},
        /** @param {any} context @param {any} [options] */
        removeConsumer(context,options={}){return runtimeClient.request('removeConsumer',{context,...options});},
    };
    return {desk,resetDeskInstallation(/** @type {any} */ options){return runtimeClient.resetDeskInstallation(options);}};
}
/** @param {string} stage @param {unknown} error */
function reportInitializationFailure(stage, error) {
    let name='Error';
    try {if(error instanceof Error&&['Error','TypeError','RangeError','DOMException'].includes(error.name))name=error.name;} catch {}
    try {diagnosticLog.error('Browser initialization failed',{stage:'document.runtime',outcome:'failed',errorName:name});} catch {}
}
/** @param {unknown} error */
function reportResourceLifecycleFailure(error) {
    let name='Error';
    try {if(error instanceof Error&&['Error','TypeError','RangeError','DOMException'].includes(error.name))name=error.name;} catch {}
    try {diagnosticLog.error('Resource document lifecycle failed',{stage:'document.resource',outcome:'failed',errorName:name});} catch {}
}

async function startDesk() {
    const standalone=window.parent===window;
    /** @type {any} */ let officeContextReloadGuard=null;
    if(standalone){
        officeContextReloadGuard=createOfficeContextReloadGuard(window,
            ()=>applicationPresentation?.beforeOfficeContextChange?.()??true);
        lifecycle.track(officeContextReloadGuard);
    }
    const container = new Container({namespaces: [
        {prefix:'Pde_Desk_Web_', target:new URL('/pde/desk/src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Web_Browser_', target:new URL('/pde/desk/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'TeqFw_Log_',target:new URL('/pde/desk/log/',import.meta.url).href,defaultExt:'.mjs'},
        {prefix:'TeqFw_Log_Console_',target:new URL('/pde/desk/log-console/',import.meta.url).href,defaultExt:'.mjs'},
    ]});
    const connectRuntime=await container.get('Pde_Desk_Web_Browser_runtimeClient__connectDeskRuntime');
    const setDiagnosticRelay=await container.get('Pde_Desk_Web_Browser_diagnostics__setDiagnosticRelay');
    const logProvider=await container.get('TeqFw_Log_Provider$');
    void (async()=>{
      try {
        const provider=logProvider;
        const {default:rules}=await import('/pde/desk/log-policy.mjs');
        provider.policy.setRules(rules);
        if(lifecycle.retired){diagnosticLoggerDisabled=true;pendingDiagnosticRecords.length=0;return;}
        boundDiagnosticProvider=provider;
        for(const record of pendingDiagnosticRecords.splice(0))writeDiagnostic(record.source,record.level,record.message,record.data);
        diagnosticLog.info('Desk document runtime started',{stage:'document.runtime',outcome:'started',view:standalone?'standalone':'embedded'});
      } catch {diagnosticLoggerDisabled=true;pendingDiagnosticRecords.length=0;}
    })();
    startupStage = 'validating Resource composition';
    try {
    validateResourceComposition(resourceApplication,{presentationRequired:false});
    } catch (error) {
        reportInitializationFailure(startupStage, error);
        window.__pdeDeskFail?.('composition');
        return;
    }
    if(!standalone&&resourceApplication.resourceLifecycle){
        void lifecycle.acquire(()=>resourceApplication.resourceLifecycle.start({view:standalone?'standalone':'embedded',logger:diagnosticLogger}))
            .then(()=>diagnosticLog.info('Desk document Resource lifecycle started',{stage:'document.resource',outcome:'started',view:standalone?'standalone':'embedded'}))
            .catch(reportResourceLifecycleFailure);
    }
    startupStage = 'connecting to Desk SharedWorker Runtime';
    try {
        if (lifecycle.retired) return;
        runtimeClient = await lifecycle.acquire(async() => {
            const client=await connectRuntime({setDiagnosticRelay,adapters,defaultExposition,logger:diagnosticLog,onState:(/** @type {{status:string}} */ state)=>{
                dashboardLifecycle={status:state.status==='available'?'available':state.status==='initializing'?'initializing':'unavailable'};
                const route=router?.state?.route;
                if(typeof route==='string')applicationPresentation?.render?.({route});
            }});
            const unsubscribe=resourceApplication.subscribeOperationCatalog?.(client.updateLocalAdapters);
            const relay=(/** @type {MessageEvent} */ event)=>client.forwardOfficeMessage(event,window.parent,config.trustedOfficeOrigins);
            window.addEventListener('message',relay);
            return Object.freeze({...client,close(){unsubscribe?.();window.removeEventListener('message',relay);client.close();}});
        });
        if (lifecycle.retired) return;
        application=remoteApplication();
        diagnosticLog.info('Desk document runtime connected',{stage:'document.runtime',outcome:'connected',view:standalone?'standalone':'embedded'});
    } catch (error) {
        if (lifecycle.retired) return;
        reportInitializationFailure(startupStage, error);
        throw Object.assign(Error('Desk SharedWorker Runtime is unavailable'), {deskFailure:'runtime'});
    }
    dashboardLifecycle = {status:'available'};
    bootstrapResponder.runtimeReady(application.desk.deskId);
    // The bridge is a machine document even when opened directly. It starts
    // the local Runtime and answers Office bootstrap, but never mounts UI.
    if (window.location.pathname === '/pde/bridge') return;
    const deskComponents = await container.get('Pde_Desk_Web_Browser_deskComponents__createDeskComponents$');
    capabilities = deskComponents.createCapabilities({getLifecycle:() => dashboardLifecycle, getApplication:() => application,
        getAdapters:() => [{operations:runtimeClient?.getState()?.operations ?? adapters.flatMap((/** @type {any} */ adapter)=>adapter.operations)}], windowObject:window});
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
    const officeContext=deskComponents.resolveOfficeContext({hash:window.location.hash,attachments:application.desk.snapshot().attachments});
    try {
        if (lifecycle.retired) return;
        startupStage = 'starting Desk router';
        router = lifecycle.track(deskComponents.createDeskRouter({beforeNavigate:(/** @type {{from:string|null;to:string|null}} */ change)=>
                applicationPresentation?.beforeNavigate?.(change)??true,changed:(/** @type {{route:string|null}} */ change) => {
                const {route}=change;
            try {
                applicationPresentation?.render({route});
            } catch (error) {
                reportInitializationFailure('rendering PDE route', error);
                if (deskReady) window.__pdeDeskFail?.('presentation-late');
                throw error;
            }
        }}));
        router.start();
        const mount = document.getElementById('desk-app');
        if (!mount) throw Error('Resource application mount point is missing');
        const pageTemplate = /** @type {HTMLTemplateElement|null} */ (document.querySelector('#pde-pages-template'));
        const templateRoot = pageTemplate?.content.children.length === 1 ? pageTemplate.content.firstElementChild : null;
        if (!templateRoot) throw Error('Rendered common PDE page template is missing its single root element');
        applicationPresentation = deskComponents.mountPdePages({document, container:mount, capabilities,
            resource:{name:resourceApplication.resourceName || 'Resource', version:resourceApplication.resourceVersion,
                entrypoint:resourceApplication.resourceEntryPoint || '/', operations:adapters.flatMap((/** @type {any} */ adapter)=>adapter.operations),
                navigationEntryPoint:resourceApplication.resourceNavigationEntryPoint || resourceApplication.resourceEntryPoint || '/',
                refreshOperationCatalog:typeof resourceApplication.refreshOperationCatalog==='function' ? async()=>{
                    const next=await resourceApplication.refreshOperationCatalog();
                    const diagnostic=next[0]?.catalogueDiagnostics;
                    let result;
                    try {
                        const rollback=await resourceApplication.prepareOperationCatalog?.(next);
                        try { result=await runtimeClient.replaceAdapters(next); }
                        catch(error) {
                            try { await rollback?.(); } catch(rollbackError) {
                                console.error('[mcp-catalogue] snapshot rollback failed',rollbackError);
                                throw Error('Catalogue replacement failed and the local snapshot could not be restored.');
                            }
                            throw error;
                        }
                        resourceApplication.publishOperationCatalog?.();
                    }
                    catch(error) {
                        if(diagnostic) console.info('[mcp-catalogue]',{correlationId:diagnostic.correlationId,stage:'runtime-replacement',outcome:'failed'});
                        throw error;
                    }
                    if(diagnostic) {
                        const runtimeCount=result?.operationCount;
                        console.info('[mcp-catalogue]',{correlationId:diagnostic.correlationId,stage:'runtime-replacement',
                            acceptedCount:diagnostic.acceptedCount,runtimeCount:runtimeCount ?? null});
                    }
                    return diagnostic;
                } : undefined,
                policyPresentation:resourceApplication.policyPresentation},
            officeContextSelectionChanged:(/** @type {string} */ hash)=>officeContextReloadGuard?.setSelectedHash(hash),
            route:router.state.route,officeContext,templateRoot:templateRoot.cloneNode(true)});
        if (typeof applicationPresentation?.render !== 'function')
            throw Error('Common PDE page mount must return a route renderer');
        applicationPresentation.render({route:router.state.route});
        readiness.presentationReady();
        readiness.mountComplete();
    } catch (error) {
        if (lifecycle.retired) return;
        startupStage = 'starting PDE presentation';
        reportInitializationFailure(startupStage, error);
        throw Object.assign(Error('PDE page presentation initialization failed'), {deskFailure:'presentation'});
    }
}

export {startDesk};

export const __deps__ = Object.freeze({startDesk:Object.freeze({})});
