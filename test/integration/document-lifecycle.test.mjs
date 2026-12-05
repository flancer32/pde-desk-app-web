import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createDocumentLifecycle} from '../../web/document-lifecycle.mjs';
import {createDeskBootstrapResponder} from '../../web/bootstrap.mjs';
import {createDeskReadinessResponder,createReadinessGate} from '../../web/readiness.mjs';

function fakeWindow() {
    /** @type {Map<string,Set<(event:any)=>void>>} */ const listeners = new Map();
    /** @type {any} */ const windowObject={
        addEventListener(/** @type {string} */ name, /** @type {(event:any)=>void} */ listener) {
            const group = listeners.get(name) ?? new Set();
            group.add(listener);
            listeners.set(name, group);
        },
        removeEventListener(/** @type {string} */ name, /** @type {(event:any)=>void} */ listener){listeners.get(name)?.delete(listener);},
        dispatch(/** @type {string} */ name, /** @type {any} */ event = {}) {for (const listener of listeners.get(name) ?? []) listener(event);},
    };
    windowObject.parent=windowObject;
    return windowObject;
}

test('inline document bootstrap captures Office identity request before delayed Desk module import',async()=>{
    const windowObject=fakeWindow();
    /** @type {{data:any;origin:string}[]} */ const sent=[];
    const parent={postMessage:(/** @type {any} */ data,/** @type {string} */ origin)=>sent.push({data,origin})};
    windowObject.parent=parent;
    await installDocumentScreen(windowObject);
    const request={type:'pde.desk.bootstrap.request',v:1,request:Buffer.alloc(32,7).toString('base64url')};
    windowObject.dispatch('message',{source:parent,origin:'https://untrusted.example',data:{...request,request:Buffer.alloc(32,6).toString('base64url')},ports:[]});
    windowObject.dispatch('message',{source:parent,origin:'https://office.example',data:request});

    // This is the first point at which the delayed desk.mjs module has executed.
    const responder=createDeskBootstrapResponder({windowObject,trustedOfficeOrigins:['https://office.example'],logger:{info(){}}});
    responder.runtimeReady('123e4567-e89b-42d3-a456-426614174000');
    assert.deepEqual(sent,[{origin:'https://office.example',data:{type:'pde.desk.bootstrap.response',v:1,
        request:request.request,deskId:'123e4567-e89b-42d3-a456-426614174000'}}]);
    responder.close();
});

test('Desk readiness responder uses the supplied TeqFW logger and has no console fallback',()=>{
    const previousInfo=console.info;
    let consoleCalls=0;
    /** @type {{message:string;data:any}[]} */ const records=[];
    console.info=()=>{consoleCalls++;};
    try {
        const windowObject=fakeWindow();
        /** @type {{data:any;origin:string}[]} */ const sent=[];
        const parent={postMessage:(/** @type {any} */ data,/** @type {string} */ origin)=>sent.push({data,origin})};
        windowObject.parent=parent;
        const responder=createDeskReadinessResponder({windowObject,trustedOfficeOrigins:['https://office.example'],
            logger:{info:(/** @type {string} */ message,/** @type {any} */ data)=>records.push({message,data})}});
        responder.runtimeReady();
        responder.presentationReady();
        windowObject.dispatch('message',{source:parent,origin:'https://office.example',ports:[],data:{
            type:'pde.desk.readiness.request',v:1,request:Buffer.alloc(32,8).toString('base64url')}});
        responder.close();

        const withoutLogger=fakeWindow();
        withoutLogger.parent={postMessage(){}};
        const quietResponder=createDeskReadinessResponder({windowObject:withoutLogger,trustedOfficeOrigins:['https://office.example']});
        quietResponder.runtimeReady();
        quietResponder.presentationReady();
        quietResponder.close();

        const failingWindow=fakeWindow();
        const failingParent={postMessage(){throw new TypeError('blocked');}};
        failingWindow.parent=failingParent;
        /** @type {any[]} */ const failureRecords=[];
        const failingResponder=createDeskReadinessResponder({windowObject:failingWindow,trustedOfficeOrigins:['https://office.example'],
            logger:{info:(/** @type {any} */ _message,/** @type {any} */ data)=>failureRecords.push(data)}});
        failingWindow.dispatch('message',{source:failingParent,origin:'https://office.example',ports:[],data:{
            type:'pde.desk.readiness.request',v:1,request:Buffer.alloc(32,9).toString('base64url')}});
        failingResponder.runtimeReady();
        failingResponder.presentationReady();

        assert.equal(consoleCalls,0);
        assert.equal(sent.length,1);
        assert.deepEqual(records.map(record=>record.message),[
            'Desk readiness event','Desk readiness event','Desk readiness event','Desk readiness event','Desk readiness event',
        ]);
        assert.deepEqual(records.map(record=>record.data.outcome),['initialized','initialized','accepted','sent','unavailable']);
        assert.ok(records.every(record=>record.data.stage==='document.runtime'));
        assert.ok(records.every(record=>!('request' in record.data)&&!('origin' in record.data)));
        assert.equal(failureRecords.at(-1).outcome,'failed');
        assert.equal(failureRecords.at(-1).errorName,'TypeError');
    } finally {console.info=previousInfo;}
});

async function installDocumentScreen(/** @type {any} */ windowObject) {
    const html = await readFile(new URL('../../tmpl/web/document.html', import.meta.url), 'utf8');
    const source = html.match(/<script>\s*([\s\S]*?)<\/script>/)?.[1];
    assert.ok(source, 'shared document screen script exists');
    /** @type {Map<string,any>} */ const elements = new Map();
    for (const id of ['desk-loading','desk-loading-status','desk-loading-failure','desk-app','desk-owner-view',
        'desk-presentation-failure']) {
        elements.set(id, {hidden:id !== 'desk-loading', textContent:'', focused:false, focus() {this.focused=true;}});
    }
    const documentObject = {getElementById:(/** @type {string} */ id) => elements.get(id) ?? null};
    const bootstrap = source.slice(0, source.indexOf("    import('/pde/desk/desk-entry.mjs')")) + '\n})();';
    vm.runInNewContext(bootstrap, {window:windowObject, document:documentObject});
    return elements;
}

test('BFCache restoration retires a ready Desk and reveals its focused lifecycle failure', async() => {
    const windowObject = fakeWindow();
    const elements = await installDocumentScreen(windowObject);
    const lifecycle = createDocumentLifecycle(windowObject, {onBfcacheRestore:() => windowObject.__pdeDeskFail('lifecycle')});
    windowObject.__pdeDeskReady('desk');
    elements.get('desk-owner-view').hidden = false;
    elements.get('desk-presentation-failure').hidden = false;
    assert.equal(elements.get('desk-app').hidden, false);
    assert.equal(elements.get('desk-loading').hidden, true);

    windowObject.dispatch('pageshow', {persisted:true});

    assert.equal(lifecycle.retired, true);
    assert.equal(elements.get('desk-app').hidden, true);
    assert.equal(elements.get('desk-owner-view').hidden, true);
    assert.equal(elements.get('desk-presentation-failure').hidden, true);
    assert.equal(elements.get('desk-loading').hidden, false);
    assert.equal(elements.get('desk-loading-failure').hidden, false);
    assert.match(elements.get('desk-loading-failure').textContent, /Reload this page to start a new Runtime/);
    assert.equal(elements.get('desk-loading-failure').focused, true);
    windowObject.__pdeDeskReady('desk');
    windowObject.__pdeDeskOwner('verified', 'runtime-owner-123');
    assert.equal(elements.get('desk-app').hidden, true, 'late signals cannot reveal a retired Runtime');
    assert.equal(elements.get('desk-loading').hidden, false);
});

test('pagehide during pending Runtime acquisition closes the late Runtime and suppresses readiness', async() => {
    const windowObject = fakeWindow();
    const lifecycle = createDocumentLifecycle(windowObject);
    /** @type {(runtime:any)=>void} */ let resolveRuntime=()=>{};
    let starts = 0, closes = 0, ownerReleases = 0, announcements = 0, ready = 0;
    const acquisition = lifecycle.acquire(() => {
        starts++;
        return new Promise(resolve => {resolveRuntime=resolve;});
    });
    const gate = createReadinessGate(() => {
        if (lifecycle.retired) return;
        announcements++;
        ready++;
    });
    windowObject.dispatch('pagehide');
    resolveRuntime({close() {closes++; ownerReleases++;}});
    const runtime = await acquisition;
    if (!lifecycle.retired && runtime) gate.runtimeReady();
    await lifecycle.whenClosed();

    assert.equal(starts, 1);
    assert.equal(closes, 1);
    assert.equal(ownerReleases, 1);
    assert.equal(announcements, 0);
    assert.equal(ready, 0);
});

test('retirement before initialization prevents Runtime start and handles initialization failure', async() => {
    const windowObject = fakeWindow();
    const lifecycle = createDocumentLifecycle(windowObject);
    let starts = 0;
    /** @type {(error:Error)=>void} */ let rejectStart=()=>{};
    const pending = lifecycle.acquire(() => {
        starts++;
        return new Promise((_resolve, reject) => {rejectStart=reject;});
    });
    windowObject.dispatch('pagehide');
    rejectStart(Error('startup failed'));
    await assert.rejects(pending, /startup failed/);
    await lifecycle.whenClosed();
    assert.equal(await lifecycle.acquire(async() => {starts++; return {close(){}};}), null);
    assert.equal(starts, 1);
    assert.equal(lifecycle.retired, true);
});

test('repeated pagehide and persisted pageshow close every acquired resource once', async() => {
    const windowObject = fakeWindow();
    const lifecycle = createDocumentLifecycle(windowObject);
    const closes = new Map();
    for (const resource of ['owner broker','Runtime','Router','Presentation listener']) {
        const value = {close() {closes.set(resource, (closes.get(resource) ?? 0) + 1);}};
        lifecycle.track(value);
        lifecycle.track(value);
    }
    windowObject.dispatch('pagehide');
    windowObject.dispatch('pagehide');
    windowObject.dispatch('pageshow', {persisted:true});
    windowObject.dispatch('pageshow', {persisted:true});
    await lifecycle.whenClosed();
    assert.deepEqual([...closes.values()], [1,1,1,1]);
});

test('ordinary startup becomes ready and page termination closes its Runtime once', async() => {
    const windowObject = fakeWindow();
    const lifecycle = createDocumentLifecycle(windowObject);
    let closes = 0, ready = 0;
    const runtime = await lifecycle.acquire(async() => ({close() {closes++;}}));
    const gate = createReadinessGate(() => {if (!lifecycle.retired) ready++;});
    if (!lifecycle.retired && runtime) gate.runtimeReady();
    gate.presentationReady();
    gate.mountComplete();
    assert.equal(ready, 1);
    windowObject.dispatch('pagehide');
    await lifecycle.whenClosed();
    assert.equal(closes, 1);
});
