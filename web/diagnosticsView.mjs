// @ts-check
import {formatTime} from './formatTime.mjs';
/** @namespace Pde_Desk_Web_Browser_diagnosticsView @description Mounts the local Desk diagnostics reader. */

/** Mount a reusable, local-only SharedWorker diagnostics reader and explicit JSON export control. */
/** @param {{container:HTMLElement;document:Document;readDiagnostics:()=>Promise<any>;download?:(contents:string,filename:string)=>void}} options */
export function mountDeskDiagnostics({container,document,readDiagnostics,download=defaultDownload(document)}) {
    container.replaceChildren();
    const root=document.createElement('section');
    root.className='pde-diagnostics';
    root.setAttribute('aria-label','Local Desk diagnostics');
    const heading=document.createElement('h3');heading.textContent='Local diagnostics';
    const scope=document.createElement('p');scope.textContent='Scope: this browser’s effective SharedWorker partition.';
    const retention=document.createElement('p');
    const status=document.createElement('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const records=document.createElement('ol');records.setAttribute('aria-label','Diagnostic records');
    const controls=document.createElement('div');
    const refreshButton=document.createElement('button');refreshButton.type='button';refreshButton.textContent='Refresh diagnostics';
    const exportButton=document.createElement('button');exportButton.type='button';exportButton.textContent='Export diagnostics';exportButton.disabled=true;
    controls.append(refreshButton,exportButton);
    root.append(heading,scope,retention,status,records,controls);
    container.append(root);

    /** @type {any} */ let snapshot=null;
    const render=()=>{
        records.replaceChildren();
        const entries=Array.isArray(snapshot?.records)?snapshot.records:[];
        for(const entry of entries){
            const item=document.createElement('li');
            item.textContent=[entry.time?formatTime(entry.time):undefined,entry.component,entry.stage,entry.outcome,entry.level,entry.phase,entry.subphase,
                Number.isFinite(entry.elapsedMs)?`${entry.elapsedMs} ms`:undefined,
                typeof entry.available==='boolean'?`available: ${entry.available}`:undefined,
                entry.challenge,entry.mode,entry.session,entry.directive,entry.resource,entry.blockedOrigin,
                entry.view,entry.reason,entry.errorName,entry.causeCode,
                ...['operationCount','durationMs','actualBytes','limitBytes','jsonBytes','compactBytes','actualCount','limitCount','actualDepth','limitDepth']
                    .filter(key=>Number.isSafeInteger(entry[key])).map(key=>`${key}: ${entry[key]}`)]
                .filter(value=>typeof value==='string'&&value).join(' · ');
            if(entry.diagnosticId||entry.invocationId||entry.messageId){
                const details=document.createElement('details');
                const summary=document.createElement('summary');summary.textContent='Show correlation identifiers';
                const identifiers=document.createElement('dl');
                for(const [label,value] of [['Desk diagnostic ID',entry.diagnosticId],['Invocation ID',entry.invocationId],['Message ID',entry.messageId]]){
                    if(typeof value!=='string')continue;
                    const term=document.createElement('dt');term.textContent=label;
                    const description=document.createElement('dd');description.textContent=escapeIdentifier(value);
                    identifiers.append(term,description);
                }
                details.append(summary,identifiers);
                item.append(details);
            }
            records.append(item);
        }
        exportButton.disabled=snapshot?.status!=='available'||entries.length===0;
        if(snapshot?.status==='available'||snapshot?.status==='empty'){
            const days=Math.max(1,Math.ceil((snapshot.retentionMs??259200000)/86400000));
            retention.textContent=`Up to ${snapshot.maxRecords??500} records are kept in memory for at most ${days} days.`;
            status.textContent=entries.length?`${entries.length} local diagnostic records available.`:'No local diagnostic records are available.';
        }else{
            retention.textContent='';
            status.textContent='Local diagnostics are unavailable from the active Desk SharedWorker.';
        }
    };
    const refresh=async()=>{
        try {
            const result=await readDiagnostics();
            snapshot=result?.status==='available'||result?.status==='empty'?result:null;
        } catch {snapshot=null;}
        render();
        return {status:snapshot?.status??'unavailable',count:snapshot?.records?.length??0};
    };
    refreshButton.addEventListener('click',()=>{void refresh();});
    exportButton.addEventListener('click',async()=>{
        const current=await refresh();
        if(current.status!=='available'||current.count===0)return;
        try {
            download(JSON.stringify(snapshot,null,2),'pde-desk-diagnostics.json');
            status.textContent='Local diagnostics exported by your request.';
        } catch {status.textContent='The local diagnostics export could not be prepared.';}
    });
    const ready=refresh();
    return Object.freeze({ready,refresh});
}

/** @param {Document} document @returns {(contents:string,filename:string)=>void} */
function defaultDownload(document) {
    return (contents,filename)=>{
        const view=document.defaultView;
        if(!view?.Blob||!view.URL?.createObjectURL)throw Error('Local download is unavailable');
        const url=view.URL.createObjectURL(new view.Blob([contents],{type:'application/json'}));
        const anchor=document.createElement('a');anchor.href=url;anchor.download=filename;
        try {anchor.click();} finally {view.URL.revokeObjectURL(url);}
    };
}

/** @param {string} value @returns {string} */
function escapeIdentifier(value) {
    return Array.from(value,char=>/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(char)?`\\u{${(char.codePointAt(0)??0).toString(16).toUpperCase()}}`:char).join('');
}
