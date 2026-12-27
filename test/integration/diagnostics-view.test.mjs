import test from 'node:test';
import assert from 'node:assert/strict';
import {mountDeskDiagnostics} from '../../web/diagnosticsView.mjs';

class Element {
    /** @param {string} tag */
    constructor(tag){this.tag=tag;
        /** @type {any[]} */ this.children=[];
        /** @type {Record<string,any>} */ this.attributes={};
        /** @type {Record<string,(event:any)=>any>} */ this.handlers={};
        this.textContent='';this.disabled=false;this.type='';
        /** @type {any} */ this.open=undefined;}
    /** @param {string} name @param {any} value */
    setAttribute(name,value){this.attributes[name]=value;}
    /** @param {...any} children */
    append(...children){this.children.push(...children);}
    /** @param {...any} children */
    replaceChildren(...children){this.children=[...children];}
    /** @param {string} name @param {(event:any)=>any} handler */
    addEventListener(name,handler){this.handlers[name]=handler;}
    /** @param {string} name */
    async dispatch(name){return this.handlers[name]?.({preventDefault(){}});}
}
/** @type {any} */ const document={createElement:(/** @type {string} */ tag)=>new Element(tag),createTextNode:(/** @type {string} */ text)=>({textContent:text,children:[]})};
/** @param {Element} element @returns {Element[]} */
function descendants(element){const result=[element];for(const child of element.children)if(child instanceof Element)result.push(...descendants(child));return result;}
/** @param {Element} element @returns {string} */
function text(element){return `${element.textContent}${element.children.map(child=>child instanceof Element?text(child):child.textContent??'').join('')}`;}

test('diagnostics view shows effective partition and exports only after the explicit user action',async()=>{
    const container=new Element('main');
    /** @type {{contents:string;filename:string}[]} */ const downloads=[];
    const record={time:'2026-12-03T11:59:00.000Z',component:'telegram',level:'warn',stage:'telegram.resource',outcome:'failed',
        phase:'setup: initialization_failed',subphase:'phone_session_finalization',elapsedMs:1234,
        diagnosticId:'desk-event-1',invocationId:'request-id:α/1'};
    const cspRecord={time:'2026-12-03T11:59:01.000Z',component:'telegram',level:'warn',stage:'telegram.resource',outcome:'failed',
        phase:'csp: violation',directive:'script-src-elem',resource:'script',blockedOrigin:'https://cdn.example'};
    const view=mountDeskDiagnostics(/** @type {any} */ ({container,document,
        readDiagnostics:async()=>({status:'available',scope:'effective-sharedworker-partition',retentionMs:259200000,maxRecords:500,records:[record,cspRecord]}),
        download:(/** @type {string} */ contents,/** @type {string} */ filename)=>downloads.push({contents,filename})}));
    await view.ready;
    assert.match(text(container),/effective SharedWorker partition/i);
    assert.match(text(container),/2026\/12\/03 11:59:00 UTC/);
    assert.match(text(container),/telegram\.resource/);
    assert.match(text(container),/setup: initialization_failed/);
    assert.match(text(container),/phone_session_finalization/);
    assert.match(text(container),/1234 ms/);
    assert.match(text(container),/script-src-elem/);
    assert.match(text(container),/https:\/\/cdn\.example/);
    const identifiers=descendants(container).find(item=>item.tag==='details');
    assert.ok(identifiers);
    assert.equal(identifiers.open,undefined,'correlation IDs stay behind a deliberate disclosure');
    assert.match(text(identifiers),/desk-event-1/);
    assert.match(text(identifiers),/request-id:α\/1/);
    assert.deepEqual(downloads,[]);
    const exportButton=descendants(container).find(item=>item.tag==='button'&&item.textContent==='Export diagnostics');
    assert.ok(exportButton);
    await exportButton.dispatch('click');
    assert.equal(downloads.length,1);
    const exported=/** @type {any} */ (downloads[0]);
    assert.equal(exported.filename,'pde-desk-diagnostics.json');
    assert.deepEqual(JSON.parse(exported.contents).records,[record,cspRecord]);
});

test('diagnostics view visibly escapes control characters while export preserves exact identifiers',async()=>{
    const container=new Element('main');
    /** @type {{contents:string;filename:string}[]} */ const downloads=[];
    const invocationId='request-id\n\u202E';
    const record={time:'2026-12-03T11:59:00.000Z',component:'desk.runtime',level:'info',stage:'invocation.response',outcome:'success',invocationId};
    const view=mountDeskDiagnostics(/** @type {any} */ ({container,document,
        readDiagnostics:async()=>({status:'available',scope:'effective-sharedworker-partition',retentionMs:259200000,maxRecords:500,records:[record]}),
        download:(/** @type {string} */ contents,/** @type {string} */ filename)=>downloads.push({contents,filename})}));
    await view.ready;
    const identifiers=descendants(container).find(item=>item.tag==='details');
    assert.ok(identifiers);
    assert.match(text(identifiers),/request-id\\u\{A\}\\u\{202E\}/);
    assert.equal(text(identifiers).includes(invocationId),false,'control and bidi formatting characters are displayed as visible escapes');
    const exportButton=descendants(container).find(item=>item.tag==='button'&&item.textContent==='Export diagnostics');
    await exportButton?.dispatch('click');
    assert.deepEqual(JSON.parse(downloads[0].contents).records,[record],'JSON export preserves the original identifier data exactly');
});

test('diagnostics view labels unavailable and empty data without fabricating activity',async()=>{
    const container=new Element('main');
    const view=mountDeskDiagnostics(/** @type {any} */ ({container,document,readDiagnostics:async()=>({status:'unavailable',scope:'effective-sharedworker-partition',records:[]}),
        download(){assert.fail('unavailable diagnostics cannot be exported');}}));
    await view.ready;
    assert.match(text(container),/unavailable/i);
    const exportButton=descendants(container).find(item=>item.tag==='button'&&item.textContent==='Export diagnostics');
    assert.equal(exportButton?.disabled,true);
    await exportButton?.dispatch('click');
});

test('diagnostics view distinguishes an available empty collection from an unavailable worker',async()=>{
    const container=new Element('main');
    const view=mountDeskDiagnostics(/** @type {any} */ ({container,document,
        readDiagnostics:async()=>({status:'empty',scope:'effective-sharedworker-partition',retentionMs:259200000,maxRecords:500,records:[]})}));
    await view.ready;
    assert.match(text(container),/No local diagnostic records are available/);
    assert.doesNotMatch(text(container),/diagnostics are unavailable/i);
    assert.equal(descendants(container).find(item=>item.tag==='button'&&item.textContent==='Export diagnostics')?.disabled,true);
});

test('discovery failure displays its safe cause, measurements and correlation identifier',async()=>{
    const container=new Element('main');
    const record={time:'2026-12-03T11:59:00.000Z',component:'desk.runtime',level:'error',stage:'discovery.response.validation',
        outcome:'failed',causeCode:'WIRE_TOKEN_LIMIT',operationCount:382,actualCount:100001,limitCount:100000,
        messageId:'333e4567-e89b-42d3-a456-426614174000'};
    const view=mountDeskDiagnostics(/** @type {any} */ ({container,document,
        readDiagnostics:async()=>({status:'available',records:[record]})}));
    await view.ready;
    assert.match(text(container),/WIRE_TOKEN_LIMIT/);
    assert.match(text(container),/operationCount: 382/);
    assert.match(text(container),/actualCount: 100001/);
    assert.match(text(container),/333e4567-e89b-42d3-a456-426614174000/);
});
