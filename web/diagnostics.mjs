const RETENTION_MS=3*24*60*60*1000;
const DEFAULT_MAX_RECORDS=500;
const LEVELS=new Set(['trace','debug','info','warn','error','fatal']);
const REASONS=new Set(['attachment-busy','saved-attachment-mismatch','invalid-desk-origin','runtime-closed',
    'wrong-parent-window','untrusted-office-origin','unexpected-port-count','invalid-message-shape','invalid-message-fields',
    'proof-timeout','office-key-proof-failed','attempt-expired','protocol-failed']);
const OUTCOMES=new Set(['connected','accepted','refused','received','sent','activated','failed','rejected',
    'started','initialized','eligible','unavailable','success','execution_error','not_executed','unknown']);
const CAUSE_CODES=new Set(['DESK_AUTHORITY_CHANGED','DESK_POLICY_REFUSED','RESPONSE_SIGNING_FAILED','RESOURCE_COMPLETED','RESOURCE_EXECUTION_ERROR',
    'RESOURCE_NOT_EXECUTED','RESOURCE_UNKNOWN_OUTCOME','RESOURCE_EVIDENCE_INVALID','RESOURCE_EXECUTION_FAILED']);
const SOURCES=Object.freeze({
    Pde_Desk_Web_Document:'document',
    Pde_Desk_Web_Attachment:'desk.attachment',
    Pde_Desk_Core_Desk:'desk.runtime',
});
const COMPONENT_SOURCES=Object.freeze(Object.fromEntries(Object.entries(SOURCES).map(([source,component])=>[component,source])));
const STAGES=new Set(['document.runtime','runtime.initialize','discovery.admission','invocation.admission',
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
        if(component==='document'&&['standalone','embedded'].includes(data.view))safe.view=data.view;
        if(['document','desk.attachment'].includes(component)&&typeof data.errorName==='string'&&['Error','TypeError','RangeError','DOMException'].includes(data.errorName))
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
            const allowed=new Set(['time','component','level','stage','outcome','reason','diagnosticId','invocationId','causeCode','view','errorName']);
            if(!event||typeof event!=='object'||Object.keys(event).some(key=>!allowed.has(key))||Object.keys(event).length>allowed.size)return false;
            if(Object.entries(event).some(([key,value])=>typeof value!=='string'||value.length>(['diagnosticId','invocationId'].includes(key)?1024:96)))return false;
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

const localBuffer=createDiagnosticsBuffer();
/** @type {((event:any)=>void)|null} */
let relay=null;

/** Record through the current realm's bounded volatile buffer and relay only its closed event shape. @param {any} record */
export function recordLocalDiagnostic(record) {
    try {
        const safe=sanitizeDiagnosticRecord(record);
        if(!safe)return false;
        localBuffer.appendEvent(safe);
        if(safe.component==='document')try {relay?.(safe);} catch {}
        return true;
    } catch {return false;}
}

/** Relay already-recorded early diagnostics after the Runtime client is connected. @param {((event:any)=>void)|null} send */
export function setDiagnosticRelay(send) {
    relay=typeof send==='function'?send:null;
    if(relay)for(const record of localBuffer.read().records)if(record.component==='document')try {relay(record);} catch {}
}

export function readLocalDiagnostics() {return localBuffer.read();}

/** Accept one closed worker-port diagnostic event; caller's object is never retained. @param {any} event */
export function appendLocalDiagnosticEvent(event) {
    if(event?.component!=='document')return false;
    try {return localBuffer.appendEvent(event);} catch {return false;}
}

/** @param {{write:(record:any)=>void}} [writer] */
export function createDiagnosticsWriter(writer={write:recordLocalDiagnostic}) {
    return Object.freeze({write(/** @type {any} */ record){try{writer.write(record);}catch{}}});
}
