const REQUEST='pde.desk.bootstrap.request';
const RESPONSE='pde.desk.bootstrap.response';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TOKEN=/^[A-Za-z0-9_-]{43}$/;

/** @param {unknown} value @returns {boolean} */
function validToken(value) {
    if(typeof value!=='string'||!TOKEN.test(value))return false;
    try {
        const bytes=Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/').padEnd(44,'=')),char=>char.charCodeAt(0));
        return bytes.length===32&&btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')===value;
    } catch {return false;}
}

/** @param {unknown} value @returns {boolean} */
function validOrigin(value) {
    if(typeof value!=='string')return false;
    try {const url=new URL(value);return url.protocol==='https:'&&url.origin===value&&!url.username&&!url.password;}
    catch {return false;}
}

/** @param {any} options */
export function createDeskBootstrapResponder({windowObject=globalThis.window,trustedOfficeOrigins=[],logger=console}={}) {
    if(!windowObject||!Array.isArray(trustedOfficeOrigins)||trustedOfficeOrigins.some(origin=>!validOrigin(origin)))
        throw Error('Invalid Desk bootstrap dependencies');
    const parent=windowObject.parent;
    if(!parent||parent===windowObject)return Object.freeze({runtimeReady(){},close(){}});

    let closed=false,accepted=false,malformedLogged=false;
    /** @type {string|undefined} */ let deskId;
    /** @type {{origin:string;request:string}|null} */ let pending=null;
    /** @param {string} stage @param {string} outcome @param {Record<string,unknown>} [details] */
    const log=(stage,outcome,details={})=>{try{logger.info?.('[PDE Desk]',JSON.stringify({component:'desk.bootstrap',stage,outcome,...details}));}catch{}};
    /** @param {any} event */
    const receive=event=>{
        if(closed||accepted||event.source!==parent||event.ports?.length||!trustedOfficeOrigins.includes(event.origin)||
            !event.data||typeof event.data!=='object'||Array.isArray(event.data))return;
        const message=event.data;
        if(message.type!==REQUEST)return;
        if(Object.keys(message).sort().join(',')!=='request,type,v'||message.v!==1||!validToken(message.request)){
            if(!malformedLogged){malformedLogged=true;log('request-validation','rejected',{origin:event.origin,reason:'malformed'});}return;
        }
        accepted=true;
        pending={origin:event.origin,request:message.request};
        log('request-receipt','accepted',{origin:event.origin,request:message.request});
        respond();
    };
    const respond=()=>{
        if(closed||typeof deskId!=='string'||!pending)return;
        const {origin,request}=pending;pending=null;
        try {
            parent.postMessage({type:RESPONSE,v:1,request,deskId},origin);
            log('response-transmission','sent',{origin,request,deskId});
        } catch(error) {
            log('response-transmission','failed',{origin,request,deskId,error:error instanceof Error?error.name:'Error'});
        }
    };
    const bootstrap=windowObject.__pdeDeskBootstrap;
    const unsubscribe=typeof bootstrap?.subscribe==='function'?bootstrap.subscribe(receive):null;
    if(!unsubscribe)windowObject.addEventListener('message',receive);
    return Object.freeze({
        runtimeReady(/** @type {string} */ id){
            if(closed)return;
            if(typeof id!=='string'||!UUID.test(id))throw Error('Desk Runtime returned an invalid installation UUID');
            deskId=id;log('runtime-initialization','ready');
            // A validated early request is retained until Runtime identity exists.
            respond();
        },
        close(){if(closed)return;closed=true;pending=null;if(unsubscribe)unsubscribe();else windowObject.removeEventListener('message',receive);
            bootstrap?.close?.();log('lifecycle','closed');},
    });
}

export const __deps__=Object.freeze({createDeskBootstrapResponder:Object.freeze({})});
