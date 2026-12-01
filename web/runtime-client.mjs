/** Connect one document view to the origin and partition scoped PDE SharedWorker. */
/** @param {{adapters:any[];defaultExposition?:string[];SharedWorkerCtor?:typeof SharedWorker;onState?:(state:any)=>void}} options */
export async function connectDeskRuntime({adapters, defaultExposition = [], SharedWorkerCtor = globalThis.SharedWorker, onState = () => {}}) {
    if (typeof SharedWorkerCtor !== 'function') throw Error('Desk SharedWorker is unavailable');
    const worker = new SharedWorkerCtor(new URL('./runtime-worker.mjs', import.meta.url),
        {type:'module', name:'pde-desk-runtime'});
    const port = worker.port;
    /** @type {Map<string,{resolve:(value:any)=>void;reject:(error:Error)=>void}>} */ const pending = new Map();
    /** @type {Map<string,any>} */ const endpoints = new Map();
    let sequence = 0, closed = false, connectedState=false, state = Object.freeze({status:'initializing',source:'sharedworker-runtime'});
    let resetBlockedHandler=()=>{};
    /** @type {(value?:void) => void} */ let resolveConnected;
    /** @type {(error:Error) => void} */ let rejectConnected;
    const connected=new Promise((resolve,reject)=>{resolveConnected=resolve;rejectConnected=reject;});
    worker.addEventListener('error',()=>rejectConnected(Error('Desk SharedWorker failed to load')),{once:true});
    const clientId = crypto.randomUUID();
    const standalone = globalThis.window?.parent === globalThis.window;
    /** @param {any} value */ const notify = value => {state = Object.freeze(value);onState(state);};
    port.onmessage = event => {
        const message = event.data;
        if (message?.type === 'reset') {
            if(!connectedState)rejectConnected(Error('Desk installation was reset'));
            notify({status:'unavailable',source:'sharedworker-runtime',reason:'reset-complete'});
            closed=true;port.close();
            for(const item of pending.values())item.reject(Error('Desk installation was reset'));pending.clear();
            return;
        }
        if (message?.type === 'reset-blocked') {resetBlockedHandler();return;}
        if (message?.type === 'connected') {
            connectedState=true;notify(message.state);resolveConnected();return;
        }
        if (message?.type === 'state') {notify(message.state);return;}
        if (message?.type === 'attachment-diagnostic') {
            if (message.component==='desk.offline-reconnect'&&typeof message.stage==='string'&&typeof message.outcome==='string'&&
                typeof message.origin==='string'&&(message.reason===undefined||typeof message.reason==='string')) {
                try {console.info('[PDE Desk]',JSON.stringify({component:message.component,stage:message.stage,outcome:message.outcome,
                    origin:message.origin,...(message.reason?{reason:message.reason}:{})}));} catch {}
            }
            return;
        }
        if (message?.type === 'attachment-approval') {
            Promise.resolve().then(()=>window.confirm(`${message.gateId ? `Trust Gate ${message.gateId} at ${message.gateOrigin ?? 'unknown origin'} and attach this Desk` : `Attach this Desk`} as ${message.desk} to Office ${message.office} at ${message.origin}?\nOffice key: ${message.fingerprint}\nKey continuity: ${message.continuity}${message.gatePublicJwk ? `\nGate public key: ${JSON.stringify(message.gatePublicJwk)}` : ''}`))
                .then(approved=>port.postMessage({type:'attachment-approval-result',requestId:message.requestId,approved}),
                    ()=>port.postMessage({type:'attachment-approval-result',requestId:message.requestId,approved:false}));
            return;
        }
        if (message?.type === 'endpoint-dispatch') {
            const operation = endpoints.get(message.operation);
            if (!operation) {
                port.postMessage({type:'endpoint-result',requestId:message.requestId,error:'Operation endpoint is unavailable'});
                return;
            }
            Promise.resolve().then(()=>operation.execute(message.arguments,message.executionContext)).then(result=>{
                port.postMessage({type:'endpoint-result',requestId:message.requestId,result});
            },()=>port.postMessage({type:'endpoint-result',requestId:message.requestId,error:'Operation endpoint failed'}));
            return;
        }
        if (message?.type === 'error' && !message.requestId) {rejectConnected(Error(message.message || 'Desk SharedWorker startup failed'));return;}
        const item = pending.get(message?.requestId);
        if (!item) return;
        pending.delete(message.requestId);
        if (message.type === 'error') item.reject(Error(message.message || 'Desk Runtime request failed'));
        else item.resolve(message.value);
    };
    port.onmessageerror = () => {
        notify({status:'unavailable',source:'sharedworker-runtime'});
        rejectConnected(Error('Desk SharedWorker connection was lost'));
        for (const item of pending.values()) item.reject(Error('Desk SharedWorker connection was lost'));
        pending.clear();
    };
    port.start();
    /** @param {string} action @param {Record<string,any>} [args] */ const request = (action, args = {}) => {
        if (closed) return Promise.reject(Error('Desk SharedWorker connection is closed'));
        const requestId = `${clientId}:${++sequence}`;
        return new Promise((resolve,reject)=>{
            pending.set(requestId,{resolve,reject});
            port.postMessage({type:'request',requestId,action,args});
        });
    };
    const trustViewSources=new Map();
    /** @param {string} component @param {string} stage @param {string} outcome @param {string} origin @param {string} [reason] */
    const reportAttachmentRelay=(component,stage,outcome,origin,reason)=>{
        try {console.info('[PDE Desk]',JSON.stringify({component,stage,outcome,origin,...(reason?{reason}:{})}));} catch {}
    };
    /** @param {MessageEvent} event @param {Window} parentWindow @param {string[]} trustedOrigins */
    const forwardOfficeMessage = (event,parentWindow,trustedOrigins) => {
        const message=event?.data,type=message?.type;
        const isAttachment=type==='pde.attach'||type==='pde.reconnect';
        const relayComponent='desk.attachment-relay';
        if(isAttachment)reportAttachmentRelay(relayComponent,'message-received','observed',event.origin);
        const parentOffice=event?.source===parentWindow && trustedOrigins.includes(event.origin);
        let deskTrustView=false;
        if(type==='pde.desk.view.hello'&&event?.origin===globalThis.location?.origin){
            try {
                /** @type {any} */ const source=event.source;
                const launch=source?.__pdeDeskTrustLaunchContext;
                deskTrustView=!!source&&source!==parentWindow&&source.opener===parentWindow&&launch?.token===message.launch&&
                    typeof launch.officeOrigin==='string'&&trustedOrigins.includes(launch.officeOrigin)&&
                    Number.isSafeInteger(launch.frameIndex)&&launch.frameIndex>=0&&parentWindow.frames?.[launch.frameIndex]===globalThis.window;
                if(deskTrustView){
                    const pinned=trustViewSources.get(message.launch);
                    if(pinned&&pinned!==source)deskTrustView=false;
                    else trustViewSources.set(message.launch,source);
                }
            } catch {deskTrustView=false;}
        }
        const refuse=(reason)=>{if(isAttachment)reportAttachmentRelay(relayComponent,'message-forwarding','refused',event.origin,reason);return false;};
        if(closed)return refuse('runtime-closed');
        if(!parentOffice&&!deskTrustView){
            const reason=event?.source!==parentWindow?'wrong-parent-window':!trustedOrigins.includes(event?.origin)?'untrusted-office-origin':'untrusted-source';
            return refuse(reason);
        }
        if(type===undefined)return false;
        const fields=Object.keys(message).sort().join(',');
        const transfer=event.ports?.length ? [...event.ports] : [];
        if(type==='pde.attach') {
            const legacy=fields==='communication,desk,deskId,label,nonceOffice,office,publicJwk,type';
            const v2=fields==='account,communication,desk,deskId,gate,label,nonceOffice,office,publicJwk,type,v'&&message.v===2;
            if(!parentOffice||(!legacy&&!v2))return refuse('invalid-message-shape');
            if(transfer.length!==1)return refuse('unexpected-port-count');
        } else if(type==='pde.reconnect') {
            if(!parentOffice||fields!=='communication,desk,deskId,nonceOffice,office,publicJwk,type,v'||message.v!==1)
                return refuse('invalid-message-shape');
            if(transfer.length!==1)return refuse('unexpected-port-count');
        } else if(type==='pde.desk.view.hello') {
            if(!deskTrustView || fields!=='launch,nonce,type,v' || message.v!==1 || transfer.length!==1) return false;
        } else if(type==='pde.channel.close') {
            if(!parentOffice || fields!=='communication,desk,deskId,office,type' || transfer.length!==0) return false;
        } else return false;
        try {
            port.postMessage({type:'office-window-message',clientId,origin:event.origin,data:message},transfer);
            if(isAttachment)reportAttachmentRelay(relayComponent,'message-forwarding','forwarded',event.origin);
            return true;
        } catch {for(const item of transfer)item.close();return refuse('runtime-forward-failed');}
    };
    const descriptors = [];
    for (const adapter of adapters) for (const operation of adapter.operations) {
        endpoints.set(operation.code,operation);
        descriptors.push({code:operation.code,definition:structuredClone(operation.definition)});
    }
    port.postMessage({type:'connect',clientId,standalone,operations:descriptors,defaultExposition});
    try {await connected;} catch(error) {port.close();throw error;}
    return Object.freeze({
        clientId,
        request,
        resetDeskInstallation({onBlocked=()=>{}}={}) {resetBlockedHandler=onBlocked;return request('resetDeskInstallation',{confirmed:true});},
        forwardOfficeMessage,
        readLocalInstallation(){return state;},
        getState(){return state;},
        close(){if(closed)return;closed=true;port.postMessage({type:'close',clientId});port.close();
            for(const item of pending.values())item.reject(Error('Desk SharedWorker connection closed'));pending.clear();},
    });
}

export const __deps__ = Object.freeze({connectDeskRuntime:Object.freeze({})});
