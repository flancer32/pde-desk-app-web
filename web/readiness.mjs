/** @param {() => void} handoff @returns {{runtimeReady:()=>void; presentationReady:()=>void; mountComplete:()=>void}} */
export function createReadinessGate(handoff) {
    let runtime=false, presentation=false, mounted=false, complete=false;
    const check=()=>{
        if (!complete && runtime && presentation && mounted) {
            complete=true;
            handoff();
        }
    };
    return Object.freeze({
        runtimeReady(){runtime=true;check();},
        presentationReady(){presentation=true;check();},
        mountComplete(){mounted=true;check();},
    });
}

const readinessRequestType = 'pde.desk.readiness.request';
const readinessResponseType = 'pde.desk.readiness.response';
const readinessToken = (/** @type {any} */ value) => typeof value === 'string' && /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(value);
const httpsOrigin = (/** @type {any} */ value) => {
    if (typeof value !== 'string') return false;
    try {const url = new URL(value); return url.protocol === 'https:' && url.origin === value && !url.username && !url.password;}
    catch {return false;}
};

/** Install the parent readiness listener before asynchronous Desk initialization begins.
 * @param {any} options
 * @returns {any}
 */
export function createDeskReadinessResponder({windowObject = globalThis.window, trustedOfficeOrigins = [], logger = console} = {}) {
    if (!windowObject || !Array.isArray(trustedOfficeOrigins) || trustedOfficeOrigins.some(origin => !httpsOrigin(origin)))
        throw Error('Invalid Desk readiness dependencies');
    const parent = windowObject.parent;
    if (!parent || parent === windowObject) return Object.freeze({runtimeReady(){},presentationReady(){},fail(){},close(){}});
    let closed = false, runtime = false, presentation = false, accepted = false, rejectionCount=0;
    /** @type {string|null} */ let failure = null;
    /** @type {{origin:string;request:string}|null} */ let pending = null;
    /** @param {string} stage @param {string} outcome @param {Record<string,unknown>} [details] */
    const log = (stage, outcome, details = {}) => {
        try {logger.info?.('[PDE Desk]', JSON.stringify({component:'desk.readiness',stage,outcome,...details}));} catch {}
    };
    const respond = () => {
        if (closed || !pending || !(failure || runtime && presentation)) return;
        const {origin,request}=pending; pending=null;
        const status = failure ? 'failed' : 'ready';
        const reason = failure;
        try {
            parent.postMessage({type:readinessResponseType,v:1,request,status,reason},origin);
            log('response-transmission','sent',{origin,request,status,reason});
        } catch (error) {
            log('response-transmission','failed',{origin,request,status,reason,error:error instanceof Error?error.name:'Error'});
        }
    };
    const listener = (/** @type {MessageEvent} */ event) => {
        if (closed || accepted || event.source !== parent || !trustedOfficeOrigins.includes(event.origin) ||
            event.ports?.length || !event.data || typeof event.data !== 'object' || Array.isArray(event.data)) return;
        const message=event.data;
        if(message.type!==readinessRequestType)return;
        if (Object.keys(message).sort().join(',') !== 'request,type,v' || message.type !== readinessRequestType ||
            message.v !== 1 || !readinessToken(message.request)) {
            if(rejectionCount++<3)log('request-validation','rejected',{origin:event.origin,reason:'malformed'}); return;
        }
        accepted=true; pending={origin:event.origin,request:message.request};
        log('request-receipt','accepted',{origin:event.origin,request:message.request});
        respond();
    };
    const bootstrap=windowObject.__pdeDeskReadinessBootstrap;
    const unsubscribe=typeof bootstrap?.subscribe==='function' ? bootstrap.subscribe(listener) : null;
    if(!unsubscribe)windowObject.addEventListener('message',listener);
    return Object.freeze({
        runtimeReady(){if(closed)return;runtime=true;log('runtime-initialization','ready');respond();},
        presentationReady(){if(closed)return;presentation=true;log('presentation-initialization','ready');respond();},
        fail(/** @type {string} */ reason){if(closed)return;if(reason!=='runtime-initialization'&&reason!=='presentation-initialization')throw Error('Invalid Desk readiness failure');failure=reason;log('initialization','failed',{reason});respond();},
        close(){if(closed)return;closed=true;pending=null;if(unsubscribe)unsubscribe();else windowObject.removeEventListener('message',listener);
            bootstrap?.close?.();log('lifecycle','closed');},
    });
}

export const __deps__ = Object.freeze({createReadinessGate:Object.freeze({}),createDeskReadinessResponder:Object.freeze({})});
