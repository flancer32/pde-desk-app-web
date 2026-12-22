import Container from '/pde/desk/di/esm.js';
import {requireCommandAuthority,requireConnectedClient} from './runtime-command-admission.mjs';
import {appendLocalDiagnosticEvent,readLocalDiagnostics} from './diagnostics.mjs';

/** Shared PDE owner. Resource modules are represented only by operation definitions and ports. */
const scope = /** @type {any} */ (self);
/** @type {Map<string,{port:MessagePort;operations:Map<string,any>;standalone:boolean}>} */ const clients = new Map();
/** @type {Map<string,{clientId:string;communication:string}>} */ const endpoints = new Map();
/** @type {Map<string,{resolve:(value:any)=>void;reject:(error:Error)=>void;clientId:string}>} */ const dispatches = new Map();
/** @type {Map<string,{resolve:(value:boolean)=>void;clientId:string}>} */ const approvals = new Map();
/** @type {Promise<any>|null} */ let runtimePromise = null;
/** @type {any[]|null} */ let operationCatalog = null;
/** @type {string|null} */ let acceptedCatalog = null;
/** @type {string[]|null} */ let acceptedDefaultExposition = null;
/** @type {any|null} */ let runtime = null;
/** @type {any|null} */ let bridgeWindow = null;
let resetState = 'active';
let endpointSequence = 0;
let approvalSequence = 0;
/** @type {string[]} */ let trustedOfficeOrigins = [];

/** @param {any} value */ const copy = value => structuredClone(value);
/** @param {any} key */ const publicKey = key => key?.kty === 'OKP' && key?.crv === 'Ed25519' && typeof key.x === 'string'
    ? {kty:'OKP',crv:'Ed25519',x:key.x} : null;

/** @param {any} [candidate] */
function currentState(candidate) {
    if (!runtime) return {status:'initializing',source:'sharedworker-runtime'};
    const state = candidate ?? runtime.desk.snapshot();
    const policies = state.consumers.filter((/** @type {any} */ item) => item.removed === false);
    const observedSnapshot={attachments:state.attachments.map((/** @type {any} */ item)=>({...item,officePublicJwk:publicKey(item.officePublicJwk)})),
        gates:state.gates.map((/** @type {any} */ item)=>({gate:item.gate,publicJwk:publicKey(item.publicJwk)})),
        gateOrigins:(state.gateOrigins??[]).map((/** @type {any} */ item)=>copy(item)),
        consumers:state.consumers.map((/** @type {any} */ item)=>copy(item))};
    const consumerPolicies=policies.map((/** @type {any} */ item)=>{
        const attachment=state.attachments.find((/** @type {any} */ candidate)=>candidate.office===item.office&&candidate.desk===item.desk),
            officeMetadata=attachment?.officeMetadata?.find((/** @type {any} */ metadata)=>metadata.gate===item.gate&&metadata.account===item.account);
        return {context:{deskId:runtime.desk.deskId,gate:item.gate,account:item.account,
            consumer:item.consumer,office:item.office,desk:item.desk},deskLabel:attachment?.label??item.desk,
            officeName:officeMetadata?.officeCode,consumerName:item.consumerMetadata?.name,
            officeMetadata:officeMetadata?copy(officeMetadata):undefined,
            consumerMetadata:item.consumerMetadata?copy(item.consumerMetadata):undefined,
            gateOAuthStatus:'unknown',policy:[...item.policy]};
    });
    return {
        status:'available',source:'runtime-owner-local-snapshot',observedAt:new Date().toISOString(),
        installation:{id:runtime.desk.deskId,publicKey:publicKey(runtime.desk.publicJwk)},
        attachments:state.attachments.map((/** @type {any} */ item)=>({office:item.office,desk:item.desk,label:item.label,origin:item.origin ?? null,
            relationshipRevision:item.relationshipRevision,defaultExposition:[...(item.defaultExposition??[])],fingerprint:item.officeFingerprint ?? null,publicKey:publicKey(item.officePublicJwk)})),
        trustedGates:state.gates.map((/** @type {any} */ item)=>{
            const origins=(state.gateOrigins??[]).filter((/** @type {any} */ mapping)=>mapping.gate===item.gate).map((/** @type {any} */ mapping)=>mapping.origin);
            return {origin:origins.length?origins.join(', '):'Not recorded',id:item.gate,fingerprint:item.gate,publicKey:publicKey(item.publicJwk)};
        }),
        policies:{activeEntries:policies.length,removedEntries:state.consumers.length-policies.length,
            configuredOperationAssignments:policies.reduce((/** @type {number} */ sum,/** @type {any} */ item)=>sum+item.policy.length,0)},
        snapshot:observedSnapshot,consumerPolicies,
        operationCatalogSource:'application-adapters',
        operations:operationCatalog ?? [],
        observations:{sessions:'unavailable',consumers:'unavailable',invocations:'unavailable'},
    };
}

/** @param {any} [candidate] */
function broadcastState(candidate) {
    const state=currentState(candidate);
    for (const {port} of clients.values()) try {port.postMessage({type:'state',state});} catch {}
}

function createBridgeWindow() {
    /** @type {Map<string,Set<(event:any)=>void>>} */ const listeners=new Map();
    const parent=Object.freeze({});
    bridgeWindow={parent,location:scope.location,navigator:scope.navigator,crypto:scope.crypto,
        /** @param {string} type @param {(event:any)=>void} listener */
        addEventListener(type,listener){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type)?.add(listener);},
        /** @param {string} type @param {(event:any)=>void} listener */
        removeEventListener(type,listener){listeners.get(type)?.delete(listener);},
        /** @param {any} data @param {string} origin @param {MessagePort[]} [ports] @param {string} [clientId] */
        dispatchMessage(data,origin,ports=[],clientId){
            const event={data,origin,ports,source:parent,runtimeClientId:clientId,
                /** @param {any} record */
                reportDiagnostic:(record)=>{
                    const client=clientId ? clients.get(clientId) : undefined;
                    if(!client||record?.component!=='desk.offline-reconnect'||typeof record.stage!=='string'||typeof record.outcome!=='string')return;
                    const reason=typeof record.reason==='string'&&/^[a-z0-9-]{1,80}$/.test(record.reason)?record.reason:undefined;
                    try {client.port.postMessage({type:'attachment-diagnostic',component:record.component,stage:record.stage,outcome:record.outcome,
                        origin,...(reason?{reason}:{})});} catch {}
                }};
            for(const listener of listeners.get('message')??[]) listener(event);
        }};
    return bridgeWindow;
}

/** @param {any[]} descriptors */
function operationAdapter(descriptors) {
    const operations=descriptors.map((/** @type {any} */ item)=>({code:item.code,definition:item.definition,
        async execute(){throw Error('Resource execution must use the originating iframe endpoint');}}));
    return {operations};
}

/** @param {{operation:{code:string;definition:any},arguments:any,executionContext:any,delivery:{office:string,communication:string}}} request */
async function dispatchOperation({operation,arguments:args,executionContext,delivery}) {
    const target=endpoints.get(delivery.office);
    if (!target || target.communication!==delivery.communication) return {
        outcome:'not-executed',evidence:{origin:'desk',effects:'none',reason:'The originating Resource endpoint is unavailable'},
    };
    const client=clients.get(target.clientId);
    if (!client) return {outcome:'not-executed',evidence:{origin:'desk',effects:'none',reason:'The originating Resource endpoint is unavailable'}};
    if (client.operations.get(operation.code)!==JSON.stringify(operation.definition)) return {
        outcome:'not-executed',evidence:{origin:'desk',effects:'none',reason:'The originating Resource endpoint is unavailable'},
    };
    const requestId=`endpoint-${++endpointSequence}`;
    const promise=new Promise((resolve,reject)=>dispatches.set(requestId,{resolve,reject,clientId:target.clientId}));
    try {
        client.port.postMessage({type:'endpoint-dispatch',requestId,operation:operation.code,arguments:args,executionContext});
    } catch {
        dispatches.delete(requestId);
        return {outcome:'not-executed',evidence:{origin:'desk',effects:'none',reason:'The originating Resource endpoint is unavailable'}};
    }
    return promise;
}

/** @param {{office:string,desk:string,label:string,origin:string,publicJwk:JsonWebKey,continuity:string,clientId:string,
 * gateId?:string;gateOrigin?:string;gatePublicJwk?:JsonWebKey}} request */
function requestAttachmentApproval({office,desk,label,origin,publicJwk,continuity,clientId,gateId,gateOrigin,gatePublicJwk}) {
    const client=clients.get(clientId);
    if(!client?.standalone)return Promise.resolve(false);
    const requestId=`approval-${++approvalSequence}`;
    const digestPromise=/** @type {Promise<ArrayBuffer>} */ (scope.crypto.subtle.digest('SHA-256',new TextEncoder().encode(publicJwk.x)));
    return digestPromise.then((digest)=>{
        const fingerprint=[...new Uint8Array(digest).slice(0,8)].map(byte=>byte.toString(16).padStart(2,'0')).join(':');
        const promise=new Promise(resolve=>approvals.set(requestId,{resolve,clientId}));
        client.port.postMessage({type:'attachment-approval',requestId,office,desk,label,origin,fingerprint,continuity,
            ...(gateId?{gateId}:{}),...(gateOrigin?{gateOrigin}:{}),...(gatePublicJwk?{gatePublicJwk:publicKey(gatePublicJwk)}:{})});
        return promise;
    });
}

/** @param {any[]} descriptors @param {string[]} defaultExposition */
async function startRuntime(descriptors, defaultExposition) {
    operationCatalog=descriptors.map((/** @type {any} */ item)=>({code:item.code,definition:copy(item.definition),group:item.group,description:item.definition.document.description,
        inputSchema:copy(item.definition.document.inputSchema),
        outputSchema:item.definition.document.outputSchema?copy(item.definition.document.outputSchema):null}));
    const container=new Container({namespaces:[
        {prefix:'Pde_Desk_Web_',target:new URL('/pde/desk/src/',import.meta.url).href,defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Web_Browser_',target:new URL('/pde/desk/',import.meta.url).href,defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Core_',target:new URL('/pde/desk/core/src/',import.meta.url).href,defaultExt:'.mjs'},
        {prefix:'Pde_Wire_',target:new URL('/pde/desk/wire/src/',import.meta.url).href,defaultExt:'.mjs'},
        {prefix:'TeqFw_Log_',target:new URL('/pde/desk/log/',import.meta.url).href,defaultExt:'.mjs'},
        {prefix:'TeqFw_Log_Console_',target:new URL('/pde/desk/log-console/',import.meta.url).href,defaultExt:'.mjs'},
    ]});
    const logger=await container.get('TeqFw_Log_Provider$');
    const {default:logPolicyRules}=await import('/pde/desk/log-policy.mjs');
    const {default:deskConfig}=await import('./desk-config.mjs');
    trustedOfficeOrigins=[...deskConfig.trustedOfficeOrigins];
    logger.policy.setRules(logPolicyRules);
    const composition=await container.get('Pde_Desk_Web_Application$');
    const windowObject=createBridgeWindow();
    runtime=await composition.start({adapters:[operationAdapter(descriptors)],defaultExposition,
        windowObject,cryptoObject:scope.crypto,dispatchOperation,onStateChanged:broadcastState,
        onBindingOpen:(/** @type {any} */ {delivery,clientId})=>endpoints.set(delivery.office,{clientId,communication:delivery.communication}),
        onBindingClose:(/** @type {any} */ {delivery,clientId})=>{const current=endpoints.get(delivery.office);
            if(current && current.clientId===clientId && current.communication===delivery.communication)endpoints.delete(delivery.office);},
        approveAttachment:requestAttachmentApproval,
        trustedOfficeOrigins:deskConfig.trustedOfficeOrigins,logger});
    broadcastState();
    return currentState();
}

/** @param {any[]} descriptors */
function catalogKey(descriptors) {
    return JSON.stringify([...descriptors].sort((a,b)=>a.code.localeCompare(b.code)));
}

/** @param {string} action @param {any} args @param {string|null} client */
async function command(action,args,client) {
    if(resetState!=='active')throw Error('Desk installation is resetting or unavailable');
    const desk=runtime?.desk;
    if (!desk) throw Error('Desk Runtime is unavailable');
    switch(action) {
        case 'readLocalInstallation': return currentState();
        case 'readLocalDiagnostics': return readLocalDiagnostics();
        case 'listConsumerPolicies': return desk.listConsumerPolicies();
        case 'registerLocalAdapters': {
            if (!Array.isArray(args?.operations)) throw Error('Invalid local Operation catalogue');
            const descriptors=args.operations;
            const active=new Map((operationCatalog ?? []).map(item=>[item.code,JSON.stringify(item.definition)]));
            if (descriptors.length!==active.size || new Set(descriptors.map((/** @type {any} */ item)=>item.code)).size!==descriptors.length ||
                descriptors.some((/** @type {any} */ item)=>active.get(item.code)!==JSON.stringify(item.definition)))
                throw Error('Local Operation catalogue does not match the Runtime catalogue');
            const owner=client ? clients.get(client) : undefined;
            if (!owner) throw Error('Desk Runtime client is not connected');
            owner.operations=new Map(descriptors.map((/** @type {any} */ item)=>[item.code,JSON.stringify(item.definition)]));
            return {status:'updated'};
        }
        case 'replaceAdapters': {
            if (!Array.isArray(args?.operations)) throw Error('Invalid Operation catalogue');
            const descriptors=copy(args.operations);
            desk.replaceAdapters([operationAdapter(descriptors)]);
            acceptedCatalog=catalogKey(descriptors);
            operationCatalog=descriptors.map((/** @type {any} */ item)=>({code:item.code,definition:copy(item.definition),description:item.definition.document.description,
                label:item.definition.document.title,group:item.group,inputSchema:copy(item.definition.document.inputSchema),
                outputSchema:item.definition.document.outputSchema?copy(item.definition.document.outputSchema):null}));
            const owner=client ? clients.get(client) : undefined;
            if(owner)owner.operations=new Map(descriptors.map((/** @type {any} */ item)=>[item.code,JSON.stringify(item.definition)]));
            broadcastState();
            return {status:'updated',operationCount:descriptors.length};
        }
        case 'approveGateKey': {
            const key=args?.publicJwk;
            if (args.confirmed !== true || !publicKey(key)) throw Error('Gate approval was not confirmed');
            return {status:'approved',gate:await desk.trustGate(key,{...args.options,confirmed:true,
                expectedGateState:args.options?.expectedGateState ?? desk.snapshot()})};
        }
        case 'removeGateTrust': {
            if(args?.confirmed!==true||typeof args.gate!=='string'||!args.gate)throw Error('Gate removal was not confirmed');
            await desk.removeGate(args.gate);return {status:'removed',gate:args.gate};
        }
        case 'removeOfficeAttachment': {
            if(args?.confirmed!==true||typeof args.office!=='string'||!args.office||!Number.isSafeInteger(args.relationshipRevision)||args.relationshipRevision<0)
                throw Error('Office removal requires the current relationship revision and Person confirmation');
            await desk.detach(args.office,{expectedRelationshipRevision:args.relationshipRevision});
            return {status:'removed',office:args.office,relationshipRevision:args.relationshipRevision};
        }
        case 'saveLocalPolicy':
            await desk.updateConsumerPolicy(args.context,args.expectedPolicy,args.operationCodes,args.expectedRelationshipRevision);
            return {status:'saved',operationCodes:[...args.operationCodes]};
        case 'saveDefaultExposition': {
            const attachment=desk.snapshot().attachments.find((/** @type {any} */ item)=>item.office===args?.office);
            if(!Array.isArray(args?.expected)||!Array.isArray(args?.codes)||!Number.isSafeInteger(args.expectedRelationshipRevision)||!attachment||
                attachment.relationshipRevision!==args.expectedRelationshipRevision||
                JSON.stringify([...(attachment.defaultExposition??[])].sort())!==JSON.stringify([...args.expected].sort()))
                throw Error('Default Exposition changed');
            if(new Set(args.codes).size!==args.codes.length||args.codes.some((/** @type {any} */ code)=>!args.expected.includes(code)&&!operationCatalog?.some((/** @type {any} */ item)=>item.code===code)))
                throw Error('Invalid Default Exposition');
            await desk.setDefaultExposition(args.office,args.codes,{expectedRelationshipRevision:args.expectedRelationshipRevision,
                expectedDefaultExposition:args.expected});broadcastState();
            return {status:'saved',office:args.office,defaultExposition:[...args.codes]};
        }
        case 'removeConsumer':
            await desk.removeConsumer(args.context);return {status:'removed'};
        case 'resetDeskInstallation':
            resetState='resetting';
            try {
                await runtime.resetDeskInstallation({onBlocked:()=>{if(client)clients.get(client)?.port.postMessage({type:'reset-blocked'});}});
                resetState='complete';
                for(const item of dispatches.values())item.reject(Error('Desk installation was reset'));
                dispatches.clear();endpoints.clear();
                for(const item of approvals.values())item.resolve(false);
                approvals.clear();
                for(const [id,view] of clients)if(id!==client){view.port.postMessage({type:'reset'});view.port.close();clients.delete(id);}
                return {status:'reset'};
            } catch {
                resetState='failed';
                for(const {port} of clients.values())port.postMessage({type:'state',state:{status:'unavailable',source:'sharedworker-runtime',reason:'reset-failed'}});
                throw Error('Desk installation reset failed; the owner remains unavailable');
            }
        default: throw Error('Unsupported Desk Runtime command');
    }
}

/** @param {MessagePort} port @param {any} message */
async function connect(port, message) {
    const {clientId,standalone,operations,defaultExposition} = message;
    if(resetState==='complete'){port.postMessage({type:'reset'});return;}
    if(resetState!=='active'){port.postMessage({type:'error',message:'Desk installation reset is in progress or unavailable'});return;}
    if (typeof clientId!=='string' || typeof standalone!=='boolean' || !Array.isArray(operations)) throw Error('Invalid Desk Runtime connection');
    if (!Array.isArray(defaultExposition) || defaultExposition.some(code=>typeof code!=='string')) throw Error('Invalid Desk Operation exposition');
    const key=catalogKey(operations);
    if (runtimePromise && JSON.stringify(defaultExposition)!==JSON.stringify(acceptedDefaultExposition))
        throw Error('Desk Resource Operation catalog changed');
    if (!runtimePromise) {acceptedCatalog=key;acceptedDefaultExposition=[...defaultExposition];
        runtimePromise=startRuntime(operations,defaultExposition);}
    await runtimePromise;
    const state=currentState();
    const endpointMap=new Map(operations.map(item=>[item.code,JSON.stringify(item.definition)]));
    clients.set(clientId,{port,operations:endpointMap,standalone});
    port.postMessage({type:'connected',clientId,state});
}

scope.onconnect=(/** @type {MessageEvent} */ event)=>{
    const port=event.ports[0];
    /** @type {string|null} */ let clientId=null;
    port.onmessage=async (/** @type {MessageEvent} */ messageEvent)=>{
        const message=messageEvent.data;
        try {
            if(message?.type==='connect') {clientId=message.clientId;await connect(port,message);return;}
            if(message?.type==='diagnostic-record'&&typeof clientId==='string'&&message.clientId===clientId) {
                try {requireConnectedClient(clients,clientId,port);appendLocalDiagnosticEvent(message.record);} catch {}
                return;
            }
            if(message?.type==='endpoint-result') {
                const pending=dispatches.get(message.requestId);
                if(!pending || pending.clientId!==clientId)return;
                dispatches.delete(message.requestId);
                if(message.error)pending.reject(Error(message.error));else pending.resolve(message.result);
                return;
            }
            if(message?.type==='attachment-approval-result') {
                const pending=approvals.get(message.requestId);
                if(pending && pending.clientId===clientId){approvals.delete(message.requestId);pending.resolve(message.approved===true);}
                return;
            }
            if(message?.type==='office-window-message' && typeof clientId==='string' && message.clientId===clientId && typeof message.origin==='string') {
                try {
                    const client=requireConnectedClient(clients,clientId,port);
                    if(client.standalone!==false||!trustedOfficeOrigins.includes(message.origin))throw Error('Desk Runtime Office source is not eligible');
                    bridgeWindow?.dispatchMessage(message.data,message.origin,messageEvent.ports??[],clientId);return;
                } catch {for(const transferred of messageEvent.ports??[])try{transferred.close();}catch{}return;}
            }
            if(message?.type==='request' && typeof message.requestId==='string') {
                try {const client=requireConnectedClient(clients,clientId,port);
                    requireCommandAuthority(client,message.action,message.args);
                    const value=await command(message.action,message.args,clientId);port.postMessage({type:'response',requestId:message.requestId,value});
                    if(message.action==='resetDeskInstallation' && resetState==='complete'){port.postMessage({type:'reset'});port.close();if(clientId)clients.delete(clientId);scope.close();}}
                catch(error){port.postMessage({type:'error',requestId:message.requestId,message:error instanceof Error?error.message:'Desk Runtime command failed'});}
                return;
            }
            if(message?.type==='close') {
                if(clientId){
                    bridgeWindow?.dispatchMessage({type:'pde.runtime.client.closed'},scope.location.origin,[],clientId);
                    clients.delete(clientId);
                    for(const [office,target] of endpoints)if(target.clientId===clientId)endpoints.delete(office);
                    for(const [id,item] of dispatches)if(item.clientId===clientId){dispatches.delete(id);item.reject(Error('Resource endpoint closed'));}
                    for(const [id,item] of approvals)if(item.clientId===clientId){approvals.delete(id);item.resolve(false);}
                }
                port.close();
            }
        } catch(error) {
            try {port.postMessage({type:'error',requestId:message?.requestId,message:error instanceof Error?error.message:'Desk Runtime failed'});} catch {}
        }
    };
    port.onmessageerror=()=>{if(clientId){bridgeWindow?.dispatchMessage({type:'pde.runtime.client.closed'},scope.location.origin,[],clientId);
        clients.delete(clientId);for(const [office,target] of endpoints)if(target.clientId===clientId)endpoints.delete(office);
        for(const [id,item] of dispatches)if(item.clientId===clientId){dispatches.delete(id);item.reject(Error('Resource endpoint closed'));}
        for(const [id,item] of approvals)if(item.clientId===clientId){approvals.delete(id);item.resolve(false);}}};
    port.start();
};
