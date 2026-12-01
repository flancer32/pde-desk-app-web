import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDeskRuntime} from '../../web/runtime-client.mjs';

const snapshot={status:'available',source:'runtime-owner-local-snapshot',installation:{id:'desk-id'}};

function workerMock() {
    const messages=[];
    class SharedWorkerMock {
        addEventListener() {}
        constructor() {
            this.port={onmessage:null,onmessageerror:null,start(){},close(){},postMessage(message,transfer=[]){
                messages.push({message,transfer});
                queueMicrotask(()=>this.onmessage?.({data:message.type==='connect'?{type:'connected',state:snapshot}:
                    {type:'response',requestId:message.requestId,value:snapshot}}));
            }};
            worker=this;
        }
    }
    let worker;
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

test('Runtime connection reports its own document parent relationship',async()=>{
    const prior=globalThis.window;
    try {
        const standaloneWindow={};standaloneWindow.parent=standaloneWindow;
        globalThis.window=/** @type {any} */ (standaloneWindow);
        const standaloneMock=workerMock();
        const standaloneClient=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (standaloneMock.SharedWorkerMock)});
        assert.equal(standaloneMock.messages[0].message.standalone,true);
        standaloneClient.close();

        globalThis.window=/** @type {any} */ ({parent:{}});
        const embeddedMock=workerMock();
        const embeddedClient=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (embeddedMock.SharedWorkerMock)});
        assert.equal(embeddedMock.messages[0].message.standalone,false);
        embeddedClient.close();
    } finally {
        if(prior===undefined)delete globalThis.window;else globalThis.window=prior;
    }
});

test('Office messages cross only the exact trusted parent boundary and allowed message shapes',async()=>{
    const mock=workerMock(),client=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (mock.SharedWorkerMock)});
    const parent={},channelPort={close(){this.closed=true;}},data={type:'pde.attach',office:'office',desk:'echo',deskId:'desk',
        label:'Echo',communication:'communication',nonceOffice:'nonce',publicJwk:{kty:'OKP',crv:'Ed25519',x:'public'}};
    assert.equal(client.forwardOfficeMessage({source:{},origin:'https://office.test',data,ports:[channelPort]},parent,['https://office.test']),false);
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://attacker.test',data,ports:[channelPort]},parent,['https://office.test']),false);
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data,ports:[channelPort]},parent,['https://office.test']),true);
    const forwarded=mock.messages.at(-1);
    assert.equal(forwarded.message.type,'office-window-message');
    assert.deepEqual(forwarded.transfer,[channelPort]);
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data:{...data,extra:true},ports:[channelPort]},
        parent,['https://office.test']),false);
    const v2={type:'pde.attach',v:2,gate:'gate',account:'account',office:'office',desk:'echo',deskId:'desk',label:'Echo',
        communication:'communication',nonceOffice:'nonce',publicJwk:{kty:'OKP',crv:'Ed25519',x:'public'}};
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data:v2,ports:[channelPort]},parent,['https://office.test']),true,
        'the exact F7 v2 admission reaches the Desk owner');
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data:{...v2,savedReconnect:true},ports:[channelPort]},
        parent,['https://office.test']),false,'legacy savedReconnect is not part of the closed F7 v2 schema');
    const reconnect={type:'pde.reconnect',v:1,office:'office',desk:'echo',deskId:'desk',communication:'communication',nonceOffice:'nonce',
        publicJwk:{kty:'OKP',crv:'Ed25519',x:'public'}};
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data:reconnect,ports:[channelPort]},parent,['https://office.test']),true,
        'offline reconnect keeps its transferred port through the production relay');
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://office.test',data:reconnect,ports:[]},parent,['https://office.test']),false);
    client.close();
});

test('Desk document console records reconnect relay and worker refusal stages without payload data',async t=>{
    const logs=[];t.mock.method(console,'info',(...args)=>logs.push(args.map(String).join(' ')));
    const mock=workerMock(),client=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (mock.SharedWorkerMock)}),parent={},port={close(){}};
    const reconnect={type:'pde.reconnect',v:1,office:'office',desk:'echo',deskId:'desk',communication:'communication',nonceOffice:'nonce',
        publicJwk:{kty:'OKP',crv:'Ed25519',x:'public'}};
    assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://attacker.test',data:reconnect,ports:[port]},parent,['https://office.test']),false);
    mock.worker.port.onmessage({data:{type:'attachment-diagnostic',component:'desk.offline-reconnect',stage:'request',outcome:'refused',
        origin:'https://office.test',reason:'saved-attachment-mismatch'}});
    assert.ok(logs.some(line=>line.includes('desk.attachment-relay')&&line.includes('untrusted-office-origin')),
        'document logs why Office reconnect was rejected before SharedWorker delivery');
    assert.ok(logs.some(line=>line.includes('desk.offline-reconnect')&&line.includes('saved-attachment-mismatch')),
        'document receives the owner-confirmed offline reconnect refusal');
    assert.ok(logs.every(line=>!line.includes('public')&&!line.includes('office\",')&&!line.includes('communication')),
        'diagnostics do not include protocol payload or identity fields');
    client.close();
});


test('attachment approval displays the Worker-computed fingerprint',async()=>{
    const mock=workerMock(),prompts=[];
    const prior=globalThis.window;
    globalThis.window={confirm(message){prompts.push(message);return true;}};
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
        if(prior===undefined)delete globalThis.window;else globalThis.window=prior;
    }
});


test('Desk Runtime forwards a trust view hello only from its Office-launched popup and bound iframe',async()=>{
    const mock=workerMock(),prior=globalThis.location,priorWindow=globalThis.window,frameWindow={},parent={frames:[frameWindow]},
        launch='A'.repeat(43),popup={opener:parent,__pdeDeskTrustLaunchContext:{token:launch,officeOrigin:'https://office.test',frameIndex:0}},channelPort={close(){}};
    globalThis.location={origin:'https://desk.test'};
    globalThis.window=frameWindow;
    try {
        const client=await connectDeskRuntime({adapters:[],SharedWorkerCtor:/** @type {any} */ (mock.SharedWorkerMock)});
        const hello={type:'pde.desk.view.hello',v:1,launch,nonce:'B'.repeat(43)};
        const trustedOrigins=['https://office.test'];
        assert.equal(client.forwardOfficeMessage({source:{},origin:'https://desk.test',data:hello,ports:[channelPort]},parent,trustedOrigins),false);
        assert.equal(client.forwardOfficeMessage({source:{...popup,opener:{}},origin:'https://desk.test',data:hello,ports:[channelPort]},parent,trustedOrigins),false);
        assert.equal(client.forwardOfficeMessage({source:popup,origin:'https://desk.test',data:hello,ports:[channelPort]},parent,trustedOrigins),true);
        assert.equal(mock.messages.at(-1).message.type,'office-window-message');
        assert.equal(mock.messages.at(-1).message.clientId,client.clientId);
        assert.deepEqual(mock.messages.at(-1).transfer,[channelPort]);
        const replay={...popup};
        assert.equal(client.forwardOfficeMessage({source:replay,origin:'https://desk.test',data:hello,ports:[channelPort]},parent,trustedOrigins),false,
            'the same launch token stays pinned to its first WindowProxy');
        assert.equal(client.forwardOfficeMessage({source:parent,origin:'https://desk.test',data:hello,ports:[channelPort]},parent,trustedOrigins),false);
        assert.equal(client.forwardOfficeMessage({source:popup,origin:'https://other.test',data:hello,ports:[channelPort]},parent,trustedOrigins),false);
        client.close();
    } finally {
        if(prior===undefined)delete globalThis.location;else globalThis.location=prior;
        if(priorWindow===undefined)delete globalThis.window;else globalThis.window=priorWindow;
    }
});
