import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskRouter} from '../../web/router.mjs';
import {createPresentationReceiver, isPresentationEnvelope} from '../../web/presentation.mjs';

function fakeWindow() {
    const location = {pathname:'/connect', origin:'https://desk.example', search:'', hash:''};
    const windowListeners = new Map(), documentListeners = new Map(), failures = {push:false};
    return {failures, windowObject:{location, history:{pushState(_s,_t,path){if (failures.push) throw Error('push failed'); location.pathname=path;},replaceState(_s,_t,path){location.pathname=path;}},
        addEventListener:(name,fn)=>windowListeners.set(name,fn),removeEventListener:name=>windowListeners.delete(name)},
    documentObject:{addEventListener:(name,fn)=>documentListeners.set(name,fn),removeEventListener:name=>documentListeners.delete(name)}};
}

test('Desk Presentation v1 discovers and applies navigation in sequence without authority effects', async () => {
    const env = fakeWindow(), peer = {}, sent = [], events = [];
    const channel = 'C'.repeat(42)+'A', document = 'D'.repeat(42)+'A', discoverRequest = 'R'.repeat(42)+'A', navigateRequest = 'N'.repeat(42)+'A';
    const router = createDeskRouter(/** @type {any} */ (env)); router.start();
    const receiver = createPresentationReceiver({channel, peerOrigin:'https://office.example',
        peerWindow:/** @type {any} */ (peer), documentToken:document, deskId:'desk-installation', router,
        send:(bytes, origin)=>{assert.equal(origin,'https://office.example');sent.push(JSON.parse(bytes));},
        changed:event=>events.push(event), cryptoObject:/** @type {any} */ ({getRandomValues(bytes){bytes.fill(5);return bytes;}})});
    const deliver = message => receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:JSON.stringify(message)}));
    deliver({kind:'presentation.discover',pv:1,channel,request:discoverRequest});
    assert.deepEqual(sent[0], {kind:'presentation.ready',pv:1,channel,request:discoverRequest,
        document,deskId:'desk-installation',status:'ready',routes:['/connect','/monitor','/settings','/dashboard','/about'],route:'/connect',revision:0});
    deliver({kind:'presentation.navigate',pv:1,channel,document,request:navigateRequest,
        sequence:1,expectedRevision:0,route:'/monitor'});
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(sent.slice(1).map(message=>message.kind), ['presentation.result','presentation.state']);
    assert.equal(sent[1].status,'applied'); assert.equal(sent[1].revision,1); assert.equal(sent[1].route,'/monitor');
    assert.deepEqual(router.state,{route:'/monitor',revision:1});
    assert.equal(events.some(event=>/trust|grant|authorization/i.test(JSON.stringify(event))),false);
    const count = sent.length;
    deliver({kind:'presentation.navigate',pv:1,channel,document,request:navigateRequest,
        sequence:1,expectedRevision:0,route:'/monitor'});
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
        kind:'presentation.discover',pv:1,channel,request:'R'.repeat(42)+'A'})}));
    const deliver = (sequence, revision, route) => receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',
        data:JSON.stringify({kind:'presentation.navigate',pv:1,channel,document,
            request:'N'.repeat(42)+(sequence === 1 ? 'A' : 'E'),sequence,expectedRevision:revision,route})}));

    env.failures.push = true;
    deliver(1, 0, '/monitor');
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(router.state, {route:'/connect',revision:0});
    assert.deepEqual(sent.at(-1), {kind:'presentation.result',pv:1,channel,document,
        request:'N'.repeat(42)+'A',sequence:1,status:'unavailable',code:'transition-failed',route:'/connect',revision:0});

    env.failures.push = false;
    deliver(2, 0, '/monitor');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(sent.filter(message=>message.kind==='presentation.result').at(-1).status,'applied');
    assert.deepEqual(router.state, {route:'/monitor',revision:1});
    receiver.close(); router.close();
});

test('Desk Presentation rejects wrong channel, origin, source, document and duplicate fields without replies', () => {
    const env = fakeWindow(), peer = {}, sent = [], router = createDeskRouter(/** @type {any} */ (env)); router.start();
    const channel = 'C'.repeat(42)+'A', document = 'D'.repeat(42)+'A', request = 'R'.repeat(42)+'A';
    const receiver = createPresentationReceiver({channel,peerOrigin:'https://office.example',peerWindow:/** @type {any} */ (peer),
        documentToken:document,deskId:'desk-installation',router,send:bytes=>sent.push(bytes)});
    const discover = JSON.stringify({kind:'presentation.discover',pv:1,channel,request});
    assert.equal(isPresentationEnvelope({kind:'presentation.malformed'}),true,
        'structured-clone Presentation traffic is isolated from the Wire validator');
    receiver.accept(/** @type {any} */ ({source:{},origin:'https://office.example',data:discover}));
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://evil.example',data:discover}));
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:discover.replace('"pv":1','"pv":1,"pv":1')}));
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:JSON.stringify({...JSON.parse(discover),channel:'X'.repeat(43)})}));
    assert.equal(sent.length,0);
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:discover}));
    const readyCount = sent.length;
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:JSON.stringify({kind:'presentation.navigate',
        pv:1,channel,document:'E'.repeat(42)+'A',request:'N'.repeat(42)+'A',sequence:1,expectedRevision:0,route:'/monitor'})}));
    assert.equal(sent.length,readyCount,'wrong document token receives no response');
    assert.deepEqual(router.state,{route:'/connect',revision:0});
    receiver.close(); router.close();
});
