import test from 'node:test';
import assert from 'node:assert/strict';
import {DESK_ROUTES, createDeskRouter} from '../../web/router.mjs';
import {connectPresentationWindow as connectWindow, createPresentationReceiver as createReceiver, isPresentationEnvelope} from '../../web/presentation.mjs';
const connectPresentationWindow = options => connectWindow({...options, routes:DESK_ROUTES});
const createPresentationReceiver = options => createReceiver({...options, routes:DESK_ROUTES});

function fakeWindow() {
    const location = {pathname:'/pde/connect', origin:'https://desk.example', search:'', hash:''};
    const windowListeners = new Map(), documentListeners = new Map(), failures = {push:false};
    return {failures, windowObject:{location, history:{pushState(_s,_t,path){if (failures.push) throw Error('push failed'); location.pathname=path;},replaceState(_s,_t,path){location.pathname=path;}},
        addEventListener:(name,fn)=>windowListeners.set(name,fn),removeEventListener:name=>windowListeners.delete(name)},
    documentObject:{addEventListener:(name,fn)=>documentListeners.set(name,fn),removeEventListener:name=>documentListeners.delete(name)}};
}

test('Desk Presentation v2 discovers and applies navigation in sequence without authority effects', async () => {
    const env = fakeWindow(), peer = {}, sent = [], events = [];
    const channel = 'C'.repeat(42)+'A', document = 'D'.repeat(42)+'A', discoverRequest = 'R'.repeat(42)+'A', navigateRequest = 'N'.repeat(42)+'A';
    const router = createDeskRouter(/** @type {any} */ (env)); router.start();
    const receiver = createPresentationReceiver({channel, peerOrigin:'https://office.example',
        peerWindow:/** @type {any} */ (peer), documentToken:document, deskId:'desk-installation', router,
        send:(bytes, origin)=>{assert.equal(origin,'https://office.example');sent.push(JSON.parse(bytes));},
        changed:event=>events.push(event), cryptoObject:/** @type {any} */ ({getRandomValues(bytes){bytes.fill(5);return bytes;}})});
    const deliver = message => receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:JSON.stringify(message)}));
    deliver({kind:'presentation.discover',pv:1,channel,request:discoverRequest});
    assert.equal(sent.length,0,'Presentation v1 is ignored');
    deliver({kind:'presentation.discover',pv:2,channel,request:discoverRequest});
    assert.deepEqual(sent[0], {kind:'presentation.ready',pv:2,channel,request:discoverRequest,
        document,deskId:'desk-installation',status:'ready',routes:['/pde/connect','/pde/monitor','/pde/settings','/pde/dashboard','/pde/about'],route:'/pde/connect',revision:0});
    deliver({kind:'presentation.navigate',pv:2,channel,document,request:navigateRequest,
        sequence:1,expectedRevision:0,route:'/pde/monitor'});
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(sent.slice(1).map(message=>message.kind), ['presentation.result','presentation.state']);
    assert.equal(sent[1].status,'applied'); assert.equal(sent[1].revision,1); assert.equal(sent[1].route,'/pde/monitor');
    assert.deepEqual(router.state,{route:'/pde/monitor',revision:1});
    assert.equal(events.some(event=>/trust|grant|authorization/i.test(JSON.stringify(event))),false);
    const count = sent.length;
    deliver({kind:'presentation.navigate',pv:2,channel,document,request:navigateRequest,
        sequence:1,expectedRevision:0,route:'/pde/monitor'});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(sent.length,count+1); assert.equal(sent.at(-1).kind,'presentation.result');
    assert.equal(router.state.revision,1);
    receiver.close(); router.close();
});

test('History failure produces a correlated transition-failed result and receiver remains usable', async () => {
    const env = fakeWindow(), peer = {}, sent = [], channel = 'C'.repeat(42)+'A', document = 'D'.repeat(42)+'A';
    const router = createDeskRouter(/** @type {any} */ (env)); router.start();
    const receiver = createPresentationReceiver({channel, peerOrigin:'https://office.example',
        peerWindow:/** @type {any} */ (peer), documentToken:document, deskId:'desk-installation', router,
        send:bytes=>sent.push(JSON.parse(bytes))});
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:JSON.stringify({
        kind:'presentation.discover',pv:2,channel,request:'R'.repeat(42)+'A'})}));
    const deliver = (sequence, revision, route) => receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',
        data:JSON.stringify({kind:'presentation.navigate',pv:2,channel,document,
            request:'N'.repeat(42)+(sequence === 1 ? 'A' : 'E'),sequence,expectedRevision:revision,route})}));

    env.failures.push = true;
    deliver(1, 0, '/pde/monitor');
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(router.state, {route:'/pde/connect',revision:0});
    assert.deepEqual(sent.at(-1), {kind:'presentation.result',pv:2,channel,document,
        request:'N'.repeat(42)+'A',sequence:1,status:'unavailable',code:'transition-failed',route:'/pde/connect',revision:0});

    env.failures.push = false;
    deliver(2, 0, '/pde/monitor');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(sent.filter(message=>message.kind==='presentation.result').at(-1).status,'applied');
    assert.deepEqual(router.state, {route:'/pde/monitor',revision:1});
    receiver.close(); router.close();
});

test('Desk Presentation rejects wrong channel, origin, source, document and duplicate fields without replies', () => {
    const env = fakeWindow(), peer = {}, sent = [], router = createDeskRouter(/** @type {any} */ (env)); router.start();
    const channel = 'C'.repeat(42)+'A', document = 'D'.repeat(42)+'A', request = 'R'.repeat(42)+'A';
    const receiver = createPresentationReceiver({channel,peerOrigin:'https://office.example',peerWindow:/** @type {any} */ (peer),
        documentToken:document,deskId:'desk-installation',router,send:bytes=>sent.push(bytes)});
    const discover = JSON.stringify({kind:'presentation.discover',pv:2,channel,request});
    assert.equal(isPresentationEnvelope({kind:'presentation.malformed'}),true,
        'structured-clone Presentation traffic is isolated from the Wire validator');
    receiver.accept(/** @type {any} */ ({source:{},origin:'https://office.example',data:discover}));
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://evil.example',data:discover}));
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:discover.replace('"pv":2','"pv":1,"pv":1')}));
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:JSON.stringify({...JSON.parse(discover),channel:'X'.repeat(43)})}));
    assert.equal(sent.length,0);
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:discover}));
    const readyCount = sent.length;
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:JSON.stringify({kind:'presentation.navigate',
        pv:2,channel,document:'E'.repeat(42)+'A',request:'N'.repeat(42)+'A',sequence:1,expectedRevision:0,route:'/pde/monitor'})}));
    assert.equal(sent.length,readyCount,'wrong document token receives no response');
    assert.deepEqual(router.state,{route:'/pde/connect',revision:0});
    receiver.close(); router.close();
});

test('Desk accepts a new channel only after explicit local reset and preserves its document and router', async () => {
    const env = fakeWindow(), parent = {}, sent = [], listeners = new Map();
    const windowObject = {...env.windowObject, parent,
        addEventListener:(name, fn)=>listeners.set(name, fn), removeEventListener:name=>listeners.delete(name)};
    const router = createDeskRouter(/** @type {any} */ ({...env, windowObject})); router.start();
    const binding = connectPresentationWindow({windowObject, router, deskId:'desk-installation',
        trustedOfficeOrigins:['https://office.example'],
        cryptoObject:/** @type {any} */ ({getRandomValues(bytes){bytes.fill(6);return bytes;}})});
    const deliver = (channel, request) => listeners.get('message')?.({source:parent,origin:'https://office.example',
        data:JSON.stringify({kind:'presentation.discover',pv:2,channel,request})});
    const firstChannel='C'.repeat(42)+'A', secondChannel='D'.repeat(42)+'A';
    parent.postMessage = (bytes, origin) => {assert.equal(origin,'https://office.example');sent.push(JSON.parse(bytes));};
    const malformed=JSON.stringify({kind:'presentation.discover',pv:2,channel:'X'.repeat(42)+'A',request:'Q'.repeat(42)+'A'})
        .replace('"kind":"presentation.discover"','"kind":"presentation.discover","kind":"presentation.discover"');
    listeners.get('message')({source:parent,origin:'https://office.example',data:malformed});
    assert.equal(sent.length,0,'duplicate-member discovery cannot reserve a channel');
    deliver(firstChannel,'R'.repeat(42)+'A');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(sent.at(-1).kind,'presentation.ready');
    const document = sent.at(-1).document;
    listeners.get('message')({source:parent,origin:'https://office.example',data:JSON.stringify({kind:'presentation.navigate',
        pv:2,channel:firstChannel,document,request:'U'.repeat(42)+'A',sequence:1,expectedRevision:0,route:'/pde/monitor'})});
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(router.state,{route:'/pde/monitor',revision:1});

    deliver(secondChannel,'S'.repeat(42)+'A');
    assert.equal(sent.at(-1).channel,firstChannel,'active channel cannot be replaced by arbitrary discovery');
    assert.equal(binding.renewChannel(),true);
    assert.equal(binding.renewChannel(),true,'a repeated local reset is idempotent while renewal is armed');
    deliver(firstChannel,'T'.repeat(42)+'A');
    assert.equal(sent.at(-1).channel,firstChannel,'renewal requires a fresh Office channel nonce');
    deliver(secondChannel,'T'.repeat(42)+'A');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(sent.at(-1).channel,secondChannel);
    assert.equal(sent.at(-1).kind,'presentation.ready');
    assert.equal(sent.at(-1).document,document,'document token survives channel renewal');
    assert.deepEqual(sent.at(-1).route,'/pde/monitor','current route survives channel renewal');
    assert.equal(sent.at(-1).revision,0,'revision starts at zero for the new channel');
    assert.deepEqual(router.state,{route:'/pde/monitor',revision:0},'binding reset preserves only the route');
    listeners.get('message')({source:parent,origin:'https://office.example',data:JSON.stringify({kind:'presentation.navigate',
        pv:2,channel:secondChannel,document,request:'V'.repeat(42)+'A',sequence:1,expectedRevision:0,route:'/pde/settings'})});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(sent.at(-2).kind,'presentation.result');
    assert.equal(sent.at(-2).status,'applied','sequence restarts on the deliberately renewed channel');
    assert.deepEqual(router.state,{route:'/pde/settings',revision:1});
    binding.close(); router.close();
});

test('standalone Desk presentation composition installs no parent protocol listener', () => {
    let listeners=0;
    const windowObject={parent:null,addEventListener(){listeners++;},removeEventListener(){}};
    windowObject.parent=windowObject;
    const binding=connectPresentationWindow({windowObject,router:{},deskId:'desk-installation',trustedOfficeOrigins:['http://localhost:3000']});
    assert.equal(binding.documentToken,null);
    assert.equal(listeners,0);
    assert.equal(binding.renewChannel(),false);
    binding.close();
});

test('Desk invalidation discards queued commands from the old binding before renewed discovery', async () => {
    const env=fakeWindow(), parent={}, sent=[], listeners=new Map();
    const windowObject={...env.windowObject,parent,addEventListener:(name,fn)=>listeners.set(name,fn),
        removeEventListener:name=>listeners.delete(name)};
    const router=createDeskRouter(/** @type {any} */ ({...env,windowObject})); router.start();
    const binding=connectPresentationWindow({windowObject,router,deskId:'desk-installation',trustedOfficeOrigins:['https://office.example'],
        cryptoObject:/** @type {any} */ ({getRandomValues(bytes){bytes.fill(8);return bytes;}})});
    parent.postMessage=bytes=>sent.push(JSON.parse(bytes));
    const deliver=(message,channel=message.channel)=>listeners.get('message')({source:parent,origin:'https://office.example',
        data:JSON.stringify({...message,channel})});
    const first='A'.repeat(42)+'A', renewed='B'.repeat(42)+'A', document=binding.documentToken;
    deliver({kind:'presentation.discover',pv:2,channel:first,request:'C'.repeat(42)+'A'});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(sent.at(-1).revision,0);

    const local=router.navigate('/pde/monitor');
    deliver({kind:'presentation.navigate',pv:2,channel:first,document,request:'D'.repeat(42)+'A',
        sequence:1,expectedRevision:0,route:'/pde/settings'});
    assert.equal(binding.renewChannel(),true);
    await local;
    deliver({kind:'presentation.discover',pv:2,channel:renewed,request:'E'.repeat(42)+'A'});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(sent.at(-1).kind,'presentation.ready');
    assert.equal(sent.at(-1).route,'/pde/monitor','queued old navigation did not supersede the local route');
    assert.equal(sent.at(-1).revision,0);
    assert.equal(sent.some(message=>message.request==='D'.repeat(42)+'A' && message.kind==='presentation.result'),false,
        'closed binding does not return a late result');

    deliver({kind:'presentation.navigate',pv:2,channel:renewed,document,request:'F'.repeat(42)+'A',
        sequence:1,expectedRevision:0,route:'/pde/settings'});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(sent.at(-2).status,'applied','fresh binding starts at sequence 1 and revision 0');
    assert.deepEqual(router.state,{route:'/pde/settings',revision:1});
    binding.close(); router.close();
});

test('Desk termination invalidates queued navigation before router application', async () => {
    const env=fakeWindow(), parent={}, sent=[], listeners=new Map();
    const windowObject={...env.windowObject,parent,addEventListener:(name,fn)=>listeners.set(name,fn),
        removeEventListener:name=>listeners.delete(name)};
    const router=createDeskRouter(/** @type {any} */ ({...env,windowObject})); router.start();
    const binding=connectPresentationWindow({windowObject,router,deskId:'desk-installation',trustedOfficeOrigins:['https://office.example'],
        cryptoObject:/** @type {any} */ ({getRandomValues(bytes){bytes.fill(9);return bytes;}})});
    parent.postMessage=bytes=>sent.push(JSON.parse(bytes));
    const channel='G'.repeat(42)+'A', document=binding.documentToken;
    listeners.get('message')({source:parent,origin:'https://office.example',data:JSON.stringify({kind:'presentation.discover',
        pv:2,channel,request:'H'.repeat(42)+'A'})});
    await new Promise(resolve=>setImmediate(resolve));

    const local=router.navigate('/pde/monitor');
    listeners.get('message')({source:parent,origin:'https://office.example',data:JSON.stringify({kind:'presentation.navigate',
        pv:2,channel,document,request:'I'.repeat(42)+'A',sequence:1,expectedRevision:0,route:'/pde/settings'})});
    binding.close();
    await local;
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(router.state,{route:'/pde/monitor',revision:1});
    assert.equal(sent.some(message=>message.request==='I'.repeat(42)+'A' && message.kind==='presentation.result'),false,
        'termination prevents the stale command from committing or reporting');
    router.close();
});

test('Desk presentation boundaries reject HTTP loopback and opaque origins', () => {
    const peer={}, router={state:{route:'/pde/about',revision:0},subscribe:()=>()=>{},apply:async()=>({status:'applied'})};
    const base={channel:'C'.repeat(42)+'A',peerWindow:peer,documentToken:'D'.repeat(42)+'A',deskId:'desk',router,send(){}};
    assert.throws(()=>createPresentationReceiver({...base,peerOrigin:'http://127.0.0.1:3000'}));
    assert.throws(()=>createPresentationReceiver({...base,peerOrigin:'null'}));
    const self={};
    assert.throws(()=>connectPresentationWindow({windowObject:{parent:self,addEventListener(){},removeEventListener(){}},
        router,deskId:'desk',trustedOfficeOrigins:['http://localhost:3000']}));
});
