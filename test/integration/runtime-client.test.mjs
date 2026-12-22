import test from 'node:test';
import assert from 'node:assert/strict';
import {appendLocalDiagnosticEvent,recordLocalDiagnostic,setDiagnosticRelay,readLocalDiagnostics} from '../../web/diagnostics.mjs';
import {createContainer} from '../Runtime.mjs';
const deskComponents=await createContainer().get('Pde_Desk_Web_Browser_deskComponents__createDeskComponents$');
const connectDeskRuntime = deskComponents.connectRuntime;

const snapshot={status:'available',source:'runtime-owner-local-snapshot',installation:{id:'desk-id'}};

function workerMock() {
    /** @type {any[]} */ const messages=[];
    class SharedWorkerMock {
        addEventListener() {}
        constructor() {
            this.port={onmessage:/** @type {any} */ (null),onmessageerror:/** @type {any} */ (null),start(){},close(){},postMessage(/** @type {any} */ message,/** @type {any[]} */ transfer=[]){
                messages.push({message,transfer});
                queueMicrotask(()=>this.onmessage?.({data:message.type==='connect'?{type:'connected',state:snapshot}:
                    {type:'response',requestId:message.requestId,value:snapshot}}));
            }};
            worker=this;
        }
    }
    /** @type {any} */ let worker;
    return {SharedWorkerMock,messages,get worker(){return worker;}};
}

test('Desk Runtime client waits for SharedWorker state and uses correlated bounded requests',async()=>{
    const mock=workerMock();
    const client=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (mock.SharedWorkerMock)});
    assert.equal(client.getState().installation.id,'desk-id');
    assert.deepEqual(await client.request('readLocalInstallation'),snapshot);
    assert.equal(mock.messages[1].message.action,'readLocalInstallation');
    client.close();
});

test('document diagnostics flush after SharedWorker connection using only the safe event schema',async()=>{
    setDiagnosticRelay(null);
    recordLocalDiagnostic({source:'Pde_Desk_Web_Document',level:'info',time:new Date().toISOString(),message:'Document started',
        data:{stage:'document.runtime',outcome:'started',view:'embedded',invocationId:'opaque-wire-id',token:'secret-token',origin:'https://private.example'}});
    recordLocalDiagnostic({source:'Pde_Desk_Core_Desk',level:'info',time:new Date().toISOString(),message:'forged',
        data:{stage:'invocation.correlation',outcome:'eligible',invocationId:'444e4567-e89b-42d3-a456-426614174000',
            diagnosticId:'333e4567-e89b-42d3-a456-426614174000'}});
    const mock=workerMock(),client=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (mock.SharedWorkerMock)});
    const relay=mock.messages.find(item=>item.message.type==='diagnostic-record')?.message;
    assert.ok(relay);
    assert.deepEqual(Object.keys(relay.record).sort(),['component','invocationId','level','outcome','stage','time','view']);
    assert.equal(relay.record.component,'document','document cannot relay a forged Desk Core correlation record');
    assert.equal(relay.record.invocationId,'opaque-wire-id','a producer-written identifier is preserved without a UUID assumption');
    assert.equal(JSON.stringify(relay).includes('secret'),false);
    await client.request('readLocalDiagnostics');
    assert.equal(mock.messages.at(-1).message.action,'readLocalDiagnostics');
    client.close();
});

test('Telegram TeqFW Log records relay through the Desk SharedWorker closed collection',async()=>{
    setDiagnosticRelay(null);
    const mock=workerMock(),client=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (mock.SharedWorkerMock)});
    const container=createContainer(),provider=await container.get('TeqFw_Log_Provider$');
    provider.policy.setRules({'*':'info'});
    provider.forSource('Pde_Desk_Telegram_Application').warn('Telegram setup failed',{stage:'telegram.resource',outcome:'failed',
        phase:'setup: initialization_failed',subphase:'phone_session_finalization',reason:'client_construction_failed',
        errorName:'NetworkError',diagnosticId:'tg-attempt-01',elapsedMs:1234,phone:'+15555550123',token:'secret-token'});
    const relay=mock.messages.map(item=>item.message).findLast(message=>message.type==='diagnostic-record'&&
        message.record?.component==='telegram');
    assert.ok(relay,'TeqFW Log writer sends Telegram events through the connected Desk client');
    assert.deepEqual(Object.keys(relay.record).sort(),['component','diagnosticId','elapsedMs','errorName','level','outcome','phase','reason',
        'stage','subphase','time']);
    assert.equal(relay.record.level,'warn');
    assert.equal(relay.record.phase,'setup: initialization_failed');
    assert.equal(JSON.stringify(relay).includes('secret'),false);
    assert.equal(appendLocalDiagnosticEvent(relay.record),true,'SharedWorker accepts the closed forwarded envelope');
    provider.forSource('Pde_Desk_Telegram_Application').warn('Content Security Policy violation',{stage:'telegram.resource',
        outcome:'failed',phase:'csp: violation',directive:'script-src-elem',resource:'script',blockedOrigin:'https://cdn.example'});
    const cspRelay=mock.messages.map(item=>item.message).findLast(message=>message.type==='diagnostic-record'&&
        message.record?.component==='telegram'&&message.record.phase==='csp: violation');
    assert.ok(cspRelay);
    assert.deepEqual(Object.keys(cspRelay.record).sort(),['blockedOrigin','component','directive','level','outcome','phase','resource','stage','time']);
    assert.equal(appendLocalDiagnosticEvent(cspRelay.record),true,'Worker stores the safe CSP origin projection');
    assert.ok(readLocalDiagnostics().records.some(record=>record.component==='telegram'&&record.phase==='setup: initialization_failed'));
    assert.ok(readLocalDiagnostics().records.some(record=>record.component==='telegram'&&record.blockedOrigin==='https://cdn.example'));
    client.close();
});

test('Runtime connection reports its own document parent relationship',async()=>{
    const prior=(/** @type {any} */ (globalThis)).window;
    try {
        const standaloneWindow={};standaloneWindow.parent=standaloneWindow;
        (/** @type {any} */ (globalThis)).window=standaloneWindow;
        const standaloneMock=workerMock();
        const standaloneClient=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (standaloneMock.SharedWorkerMock)});
        assert.equal(standaloneMock.messages[0].message.standalone,true);
        standaloneClient.close();

        (/** @type {any} */ (globalThis)).window={parent:{}};
        const embeddedMock=workerMock();
        const embeddedClient=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (embeddedMock.SharedWorkerMock)});
        assert.equal(embeddedMock.messages[0].message.standalone,false);
        embeddedClient.close();
    } finally {
        if(prior===undefined)delete (/** @type {any} */ (globalThis)).window;else (/** @type {any} */ (globalThis)).window=prior;
    }
});

test('Office messages cross only the exact trusted parent boundary and allowed message shapes',async()=>{
    const mock=workerMock(),client=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (mock.SharedWorkerMock)});
    const parent={},channelPort=/** @type {any} */ ({close(){this.closed=true;}}),data={type:'pde.attach',office:'office',desk:'echo',deskId:'desk',
        label:'Echo',communication:'communication',nonceOffice:'nonce',publicJwk:{kty:'OKP',crv:'Ed25519',x:'public'}};
    assert.equal(client.forwardOfficeMessage({source:{},origin:'https://office.test',data,ports:[channelPort]},parent,['https://office.test']),false);
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://attacker.test',data,ports:[channelPort]},parent,['https://office.test']),false);
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data,ports:[channelPort]},parent,['https://office.test']),false,
        'unversioned attachment is no longer accepted');
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data:{...data,extra:true},ports:[channelPort]},
        parent,['https://office.test']),false);
    const v2={type:'pde.attach',v:2,gate:'gate',account:'account',office:'office',desk:'echo',deskId:'desk',label:'Echo',
        communication:'communication',nonceOffice:'nonce',publicJwk:{kty:'OKP',crv:'Ed25519',x:'public'}};
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data:v2,ports:[channelPort]},parent,['https://office.test']),true,
        'the exact F7 v2 admission reaches the Desk owner');
    const forwarded=mock.messages.at(-1);
    assert.equal(forwarded.message.type,'office-window-message');
    assert.deepEqual(forwarded.transfer,[channelPort]);
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data:{...v2,savedReconnect:true},ports:[channelPort]},
        parent,['https://office.test']),false,'legacy savedReconnect is not part of the closed F7 v2 schema');
    const reconnect={type:'pde.reconnect',v:1,office:'office',desk:'echo',deskId:'desk',communication:'communication',nonceOffice:'nonce',
        publicJwk:{kty:'OKP',crv:'Ed25519',x:'public'}};
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data:reconnect,ports:[channelPort]},parent,['https://office.test']),true,
        'offline reconnect keeps its transferred port through the production relay');
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data:reconnect,ports:[]},parent,['https://office.test']),false);
    client.close();
});

test('Desk document logging records safe reconnect relay and worker refusal stages',async()=>{
    /** @type {any[]} */ const logs=[];
    const logger={info:(/** @type {string} */ message,/** @type {any} */ data)=>logs.push({message,data})};
    const mock=workerMock(),client=await connectDeskRuntime({adapters:[],logger,SharedWorkerCtor:/** @type {any} */ (mock.SharedWorkerMock)}),parent={},port={close(){}};
    const reconnect={type:'pde.reconnect',v:1,office:'office',desk:'echo',deskId:'desk',communication:'communication',nonceOffice:'nonce',
        publicJwk:{kty:'OKP',crv:'Ed25519',x:'public'}};
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://attacker.test',data:reconnect,ports:[port]},parent,['https://office.test']),false);
    mock.worker.port.onmessage({data:{type:'attachment-diagnostic',component:'desk.offline-reconnect',stage:'request',outcome:'refused',
        origin:'https://office.test',reason:'saved-attachment-mismatch'}});
    assert.ok(logs.some(line=>line.data?.stage==='request'&&line.data?.outcome==='refused'&&line.data?.reason==='untrusted-office-origin'),
        'document logs why Office reconnect was rejected before SharedWorker delivery');
    assert.ok(logs.some(line=>line.data?.stage==='request'&&line.data?.outcome==='refused'&&line.data?.reason==='saved-attachment-mismatch'),
        'document receives the owner-confirmed offline reconnect refusal');
    assert.ok(logs.every(line=>!JSON.stringify(line).includes('public')&&!('origin' in line.data)&&!('office' in line.data)&&!('communication' in line.data)),
        'diagnostics do not include protocol payload or identity fields');
    client.close();
});


test('attachment approval displays the Worker-computed fingerprint',async()=>{
    const mock=workerMock();
    /** @type {string[]} */ const prompts=[];
    const prior=globalThis.window;
    (/** @type {any} */ (globalThis)).window={confirm:(/** @type {string} */ message)=>{prompts.push(message);return true;}};
    try {
        const client=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (mock.SharedWorkerMock)});
        mock.worker.port.onmessage({data:{type:'attachment-approval',requestId:'approval-1',office:'office-id',desk:'echo',
            origin:'https://office.test',fingerprint:'12:34:56:78:9a:bc:de:f0',continuity:'first-authenticated-key'}});
        await new Promise(resolve=>setImmediate(resolve));
        assert.match(prompts[0],/12:34:56:78:9a:bc:de:f0/);
        assert.equal(mock.messages.at(-1).message.type,'attachment-approval-result');
        assert.equal(mock.messages.at(-1).message.requestId,'approval-1');
        assert.equal(mock.messages.at(-1).message.approved,true);
        client.close();
    } finally {
        if(prior===undefined)delete (/** @type {any} */ (globalThis)).window;else (/** @type {any} */ (globalThis)).window=prior;
    }
});


test('Desk Runtime rejects obsolete trust view hello messages',async()=>{
    const mock=workerMock(),prior=(/** @type {any} */ (globalThis)).location,priorWindow=(/** @type {any} */ (globalThis)).window,frameWindow={},parent={frames:[frameWindow]},
        launch='A'.repeat(43),popup={opener:parent,__pdeDeskTrustLaunchContext:{token:launch,officeOrigin:'https://office.test',frameIndex:0}},channelPort={close(){}};
    (/** @type {any} */ (globalThis)).location={origin:'https://desk.test'};
    (/** @type {any} */ (globalThis)).window=frameWindow;
    try {
        const client=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (mock.SharedWorkerMock)});
        const hello={type:'pde.desk.view.hello',v:1,launch,nonce:'B'.repeat(43)};
        const trustedOrigins=['https://office.test'];
        assert.equal(client.forwardOfficeMessage({source:{},origin:'https://desk.test',data:hello,ports:[channelPort]},parent,trustedOrigins),false);
        assert.equal(client.forwardOfficeMessage({source:{...popup,opener:{}},origin:'https://desk.test',data:hello,ports:[channelPort]},parent,trustedOrigins),false);
        assert.equal(client.forwardOfficeMessage({source:popup,origin:'https://desk.test',data:hello,ports:[channelPort]},parent,trustedOrigins),false);
        const replay={...popup};
        assert.equal(client.forwardOfficeMessage({source:replay,origin:'https://desk.test',data:hello,ports:[channelPort]},parent,trustedOrigins),false,
            'the same launch token stays pinned to its first WindowProxy');
        assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://desk.test',data:hello,ports:[channelPort]},parent,trustedOrigins),false);
        assert.equal(client.forwardOfficeMessage({source:popup,origin:'https://other.test',data:hello,ports:[channelPort]},parent,trustedOrigins),false);
        client.close();
    } finally {
        if(prior===undefined)delete (/** @type {any} */ (globalThis)).location;else (/** @type {any} */ (globalThis)).location=prior;
        if(priorWindow===undefined)delete (/** @type {any} */ (globalThis)).window;else (/** @type {any} */ (globalThis)).window=priorWindow;
    }
});

test('an Office document registers and executes refreshed local adapters',async()=>{
    const mock=workerMock(), client=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (mock.SharedWorkerMock)});
    const definition={format:'urn:test',document:{title:'Tool'}};
    await client.updateLocalAdapters([{operations:[{code:'porkbun.list_domains',definition,execute:async()=>({outcome:'executed'})}]}]);
    const registration=mock.messages.find(item=>item.message.action==='registerLocalAdapters').message;
    assert.deepEqual(registration.args.operations,[{code:'porkbun.list_domains',definition}]);
    mock.worker.port.onmessage({data:{type:'endpoint-dispatch',requestId:'invocation-1',operation:'porkbun.list_domains',arguments:{}}});
    await new Promise(resolve=>setTimeout(resolve,0));
    const reply=mock.messages.find(item=>item.message.type==='endpoint-result').message;
    assert.deepEqual(reply.result,{outcome:'executed'});
    client.close();
});
