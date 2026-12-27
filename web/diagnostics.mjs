const RETENTION_MS=3*24*60*60*1000;
const DEFAULT_MAX_RECORDS=500;
const LEVELS=new Set(['trace','debug','info','warn','error','fatal']);
const REASONS=new Set(['attachment-busy','saved-attachment-mismatch','invalid-desk-origin','runtime-closed',
    'wrong-parent-window','untrusted-office-origin','unexpected-port-count','invalid-message-shape','invalid-message-fields',
    'proof-timeout','office-key-proof-failed','attempt-expired','protocol-failed','unavailable','execution_failed','cancelled',
    'lock_unavailable','session_already_attached','invalid_credentials','browser_api_unavailable','module_import_failed',
    'client_construction_failed','authorization_failed','telegram_api_id_invalid','telegram_phone_invalid','telegram_phone_banned',
    'telegram_code_invalid','telegram_code_expired','telegram_password_invalid','telegram_rate_limited','telegram_session_revoked',
    'telegram_challenge_unsupported','telegram_qr_expired','telegram_qr_invalid','telegram_password_challenge_failed',
    'telegram_password_verification_failed','session_attach_failed','connection_closed','connection_failed','unknown']);
const OUTCOMES=new Set(['connected','accepted','refused','received','sent','activated','failed','rejected',
    'started','initialized','succeeded','eligible','unavailable','success','execution_error','not_executed','unknown','cancelled','closed']);
const CAUSE_CODES=new Set(['DESK_AUTHORITY_CHANGED','DESK_POLICY_REFUSED','RESPONSE_SIGNING_FAILED','RESOURCE_COMPLETED','RESOURCE_EXECUTION_ERROR',
    'RESOURCE_NOT_EXECUTED','RESOURCE_UNKNOWN_OUTCOME','RESOURCE_EVIDENCE_INVALID','RESOURCE_EXECUTION_FAILED']);
const DISCOVERY_CAUSES=new Set(['WIRE_INVALID_CONTENT','WIRE_JSON_TOO_LARGE','WIRE_COMPACT_TOO_LARGE',
    'WIRE_OPERATION_COUNT_LIMIT','WIRE_TOKEN_LIMIT','WIRE_DEPTH_LIMIT','DISCOVERY_RESPONSE_FAILED']);
const DISCOVERY_STAGES=new Set(['discovery.response','discovery.response.validation','discovery.response.signing']);
const DISCOVERY_NUMBERS=['operationCount','durationMs','actualBytes','limitBytes','jsonBytes','compactBytes','actualCount','limitCount','actualDepth','limitDepth'];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const SOURCES=Object.freeze({
    Pde_Desk_Web_Document:'document',
    Pde_Desk_Web_Attachment:'desk.attachment',
    Pde_Desk_Core_Desk:'desk.runtime',
    Pde_Desk_Telegram_Application:'telegram',
});
const COMPONENT_SOURCES=Object.freeze(Object.fromEntries(Object.entries(SOURCES).map(([source,component])=>[component,source])));
const TELEGRAM_PHASES=new Set(['auth: authorized','auth: challenge_requested','auth: qr_completed','auth: qr_failed',
    'auth: failed','auth: qr_password_rejected','auth: qr_password_requested','auth: qr_password_submitted','auth: qr_scanned',
    'auth: qr_started','auth: qr_token_issued','auth: starting','client: created','client: creating','client: construction_failed',
    'client: creation_failed','connect: cancelled','connect: close_failed','connect: closed','connect: established',
    'connect: failed','connect: started','credentials: invalid','credentials: valid','csp: violation','form: submitted',
    'lock: acquired','lock: checking','lock: refused','lock: requesting','lock: unavailable',
    'mtcute: import_failed','mtcute: imported','mtcute: importing',
    'resource-ui: initializing','session: attached','session: joined','setup: close_failed','setup: closed',
    'session: attach_failed','setup: connection_failed','setup: connection_paused','setup: connection_ready',
    'setup: credential_persistence_failed','setup: data_removal_failed','setup: initialization_failed','setup: initialized',
    'setup: initializing','setup: mounted','setup: mounting','setup: logout_failed','setup: page_teardown_failed',
    'setup: resource_data_removed','setup: resource_unavailable','setup: restoration_failed','setup: saved_credentials_unavailable',
    'setup: signed_out']);
const TELEGRAM_SUBPHASES=new Set(['qr_session_finalization','qr_token_exchange','session_restore',
    'phone_session_finalization','qr_password_challenge','qr_password_verification','session_finalization',
    'shared_resource_owner','pagehide']);
const TELEGRAM_ERROR_NAMES=new Set(['Error','TypeError','RangeError','ReferenceError','SyntaxError','DOMException',
    'NotAllowedError','SecurityError','InvalidStateError','AbortError','NetworkError','OperationError']);
const TELEGRAM_CHALLENGES=new Set(['phone','code','password']);
const TELEGRAM_MODES=new Set(['session_restore','interactive']);
const TELEGRAM_DIRECTIVES=new Set(['script-src','script-src-elem','script-src-attr','connect-src','default-src','worker-src','other']);
const TELEGRAM_RESOURCES=new Set(['webassembly','script','network','other']);
const STAGES=new Set(['document.runtime','telegram.resource','runtime.initialize','discovery.admission','invocation.admission',
    'discovery.response','discovery.response.validation','discovery.response.signing',
    'resource.dispatch','resource.result','invocation.response','invocation.correlation','desk.receive','request','challenge','proof','channel']);
const RESOURCE_OUTCOMES=Object.freeze({'execution-success':'success','execution-error':'execution_error',
    'not-executed':'not_executed','unknown-outcome':'unknown'});

/** Convert one logger record into the closed diagnostic schema; no record payload is retained.
 * @param {{source?:unknown;level?:unknown;message?:unknown;time?:unknown;data?:any}} record
 * @param {{now?:()=>number}} [options]
 * @returns {Readonly<Record<string,any>>|null} */
export function sanitizeDiagnosticRecord(record,{now=Date.now}={}) {
    try {
        const source=typeof record?.source==='string'?record.source:'';
        const component=/** @type {any} */ (SOURCES)[source];
        const data=record?.data;
        const level=/** @type {any} */ (record?.level);
        const stage=/** @type {any} */ (data?.stage);
        let outcome=data?.outcome;
        if(source==='Pde_Desk_Core_Desk'&&stage==='runtime.initialize'&&outcome===undefined)outcome='initialized';
        if(source==='Pde_Desk_Core_Desk'&&stage==='resource.dispatch'&&outcome===undefined)outcome='started';
        if(source==='Pde_Desk_Core_Desk'&&stage==='resource.result'&&outcome===undefined)
            outcome=/** @type {any} */ (RESOURCE_OUTCOMES)[data?.resourceOutcome];
        if(!component||!LEVELS.has(level)||!STAGES.has(stage)||!OUTCOMES.has(outcome))return null;
        if(component==='telegram'&&(stage!=='telegram.resource'||!TELEGRAM_PHASES.has(data?.phase)))return null;
        const timeValue=record?.time instanceof Date?record.time.getTime():Date.parse(typeof record?.time==='string'?record.time:'');
        const current=Number(now());
        const time=Number.isFinite(timeValue)&&timeValue<=current+60000?new Date(timeValue).toISOString():new Date(current).toISOString();
        /** @type {Record<string,any>} */ const safe={time,component,level,stage,outcome};
        if(REASONS.has(data.reason))safe.reason=data.reason;
        if(typeof data.diagnosticId==='string'&&data.diagnosticId.length>0&&data.diagnosticId.length<=1024&&data.diagnosticId.isWellFormed())
            safe.diagnosticId=data.diagnosticId;
        if(typeof data.invocationId==='string'&&data.invocationId.length>0&&data.invocationId.length<=1024&&data.invocationId.isWellFormed())
            safe.invocationId=data.invocationId;
        if(CAUSE_CODES.has(data.causeCode))safe.causeCode=data.causeCode;
        if(component==='desk.runtime'&&DISCOVERY_STAGES.has(stage)){
            if(DISCOVERY_CAUSES.has(data.causeCode))safe.causeCode=data.causeCode;
            if(typeof data.messageId==='string'&&UUID.test(data.messageId))safe.messageId=data.messageId;
            for(const key of DISCOVERY_NUMBERS)if(Number.isSafeInteger(data[key])&&data[key]>=0&&data[key]<=1000000000)
                safe[key]=data[key];
        }
        if(component==='document'&&['standalone','embedded'].includes(data.view))safe.view=data.view;
        if(component==='telegram'){
            safe.phase=data.phase;
            if(TELEGRAM_SUBPHASES.has(data.subphase))safe.subphase=data.subphase;
            if(Number.isSafeInteger(data.elapsedMs)&&data.elapsedMs>=0&&data.elapsedMs<=86400000)safe.elapsedMs=data.elapsedMs;
            if(typeof data.available==='boolean')safe.available=data.available;
            if(TELEGRAM_CHALLENGES.has(data.challenge))safe.challenge=data.challenge;
            if(TELEGRAM_MODES.has(data.mode))safe.mode=data.mode;
            if(data.session==='attached')safe.session=data.session;
            if(TELEGRAM_DIRECTIVES.has(data.directive))safe.directive=data.directive;
            if(TELEGRAM_RESOURCES.has(data.resource))safe.resource=data.resource;
            if(typeof data.blockedOrigin==='string'&&isTelegramOrigin(data.blockedOrigin))safe.blockedOrigin=data.blockedOrigin;
        }
        if(typeof data.errorName==='string'&&
            (component==='telegram'&&TELEGRAM_ERROR_NAMES.has(data.errorName)||
                ['document','desk.attachment'].includes(component)&&['Error','TypeError','RangeError','DOMException'].includes(data.errorName)))
            safe.errorName=data.errorName;
        return Object.freeze(safe);
    } catch {return null;}
}

/** Keep a bounded, volatile collection owned by one SharedWorker partition. */
export function createDiagnosticsBuffer({now=Date.now,maxRecords=DEFAULT_MAX_RECORDS,retentionMs=RETENTION_MS}={}) {
    if(!Number.isSafeInteger(maxRecords)||maxRecords<1)throw Error('Diagnostic record capacity must be positive');
    if(!Number.isSafeInteger(retentionMs)||retentionMs<1||retentionMs>RETENTION_MS)throw Error('Diagnostic retention is out of range');
    /** @type {any[]} */ const records=[];
    const prune=()=>{
        const cutoff=Number(now())-retentionMs;
        for(let index=records.length-1;index>=0;index--)if(Date.parse(records[index].time)<cutoff)records.splice(index,1);
    };
    /** @param {Readonly<Record<string,any>>} safe */ const appendSafe=safe=>{
        prune();
        records.push(safe);
        while(records.length>maxRecords)records.shift();
        return true;
    };
    return Object.freeze({
        /** @param {any} record */
        append(record){
            prune();
            const safe=sanitizeDiagnosticRecord(record,{now});
            if(!safe)return false;
            return appendSafe(safe);
        },
        /** @param {any} event */
        appendEvent(event){
            const allowed=new Set(['time','component','level','stage','outcome','reason','diagnosticId','invocationId','causeCode','view',
                'errorName','phase','subphase','elapsedMs','available','challenge','mode','session','directive','resource','blockedOrigin',
                'messageId',...DISCOVERY_NUMBERS]);
            if(!event||typeof event!=='object'||Object.keys(event).some(key=>!allowed.has(key))||Object.keys(event).length>allowed.size)return false;
            if(Object.entries(event).some(([key,value])=>key==='elapsedMs'?(!Number.isSafeInteger(value)||value<0||value>86400000):
                DISCOVERY_NUMBERS.includes(key)?(!Number.isSafeInteger(value)||value<0||value>1000000000):
                key==='available'?typeof value!=='boolean':
                typeof value!=='string'||value.length>(['diagnosticId','invocationId'].includes(key)?1024:key==='blockedOrigin'?300:96)))return false;
            const source=COMPONENT_SOURCES[event?.component];
            if(!source)return false;
            const safe=sanitizeDiagnosticRecord({source,level:event.level,time:event.time,data:event},{now});
            if(!safe||safe.component!==event.component)return false;
            return appendSafe(safe);
        },
        read(){
            prune();
            const snapshot=records.map(record=>Object.freeze({...record}));
            return Object.freeze({status:snapshot.length?'available':'empty',scope:'effective-sharedworker-partition',
                retentionMs,maxRecords,records:Object.freeze(snapshot)});
        },
    });
}

/** @param {unknown} value @returns {boolean} */
function isTelegramOrigin(value) {
    if(typeof value!=='string'||value.length>300)return false;
    try {
        const url=new URL(value);
        return url.origin===value&&['http:','https:','ws:','wss:'].includes(url.protocol)&&!url.username&&!url.password;
    } catch {return false;}
}

const localBuffer=createDiagnosticsBuffer();
/** @type {((event:any)=>void)|null} */
let relay=null;

/** Record through the current realm's bounded volatile buffer and relay only its closed event shape. @param {any} record */
export function recordLocalDiagnostic(record) {
    try {
        const safe=sanitizeDiagnosticRecord(record);
        if(!safe)return false;
        localBuffer.appendEvent(safe);
        if(safe.component==='document'||safe.component==='telegram')try {relay?.(safe);} catch {}
        return true;
    } catch {return false;}
}

/** Relay already-recorded early diagnostics after the Runtime client is connected. @param {((event:any)=>void)|null} send */
export function setDiagnosticRelay(send) {
    relay=typeof send==='function'?send:null;
    if(relay)for(const record of localBuffer.read().records)if(record.component==='document'||record.component==='telegram')try {relay(record);} catch {}
}

export function readLocalDiagnostics() {return localBuffer.read();}

/** Accept one closed worker-port diagnostic event; caller's object is never retained. @param {any} event */
export function appendLocalDiagnosticEvent(event) {
    if(event?.component!=='document'&&event?.component!=='telegram')return false;
    try {return localBuffer.appendEvent(event);} catch {return false;}
}

/** @param {{write:(record:any)=>void}} [writer] */
export function createDiagnosticsWriter(writer={write:recordLocalDiagnostic}) {
    return Object.freeze({write(/** @type {any} */ record){try{writer.write(record);}catch{}}});
}
