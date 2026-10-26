import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskRouter} from '../../web/router.mjs';
import {createPresentationReceiver} from '../../web/presentation.mjs';

function fakeWindow() {
    const location = {pathname:'/connect', origin:'https://desk.example', search:'', hash:''};
    const windowListeners = new Map(), documentListeners = new Map();
    return {windowObject:{location, history:{pushState(_s,_t,path){location.pathname=path;},replaceState(_s,_t,path){location.pathname=path;}},
        addEventListener:(name,fn)=>windowListeners.set(name,fn),removeEventListener:name=>windowListeners.delete(name)},
    documentObject:{addEventListener:(name,fn)=>documentListeners.set(name,fn),removeEventListener:name=>documentListeners.delete(name)}};
}

test('Desk Presentation v1 negotiates and applies navigation in sequence without authority effects', async () => {
    const env = fakeWindow(), peer = {}, sent = [], events = [];
    const router = createDeskRouter(/** @type {any} */ (env)); router.start();
    const receiver = createPresentationReceiver({channel:'C'.repeat(43), peerOrigin:'https://office.example',
        peerWindow:/** @type {any} */ (peer), documentToken:'D'.repeat(43), router, send:(bytes, origin)=>{assert.equal(origin,'https://office.example');sent.push(JSON.parse(bytes));},
        changed:event=>events.push(event), cryptoObject:/** @type {any} */ ({getRandomValues(bytes){bytes.fill(5);return bytes;}})});
    const deliver = message => receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:JSON.stringify(message)}));
    deliver({kind:'presentation.discover',pv:1,channel:'C'.repeat(43),request:'R'.repeat(43),versions:[1]});
    assert.deepEqual(sent[0], {kind:'presentation.ready',pv:1,channel:'C'.repeat(43),request:'R'.repeat(43),
        document:'D'.repeat(43),versions:[1],version:1,status:'ready',routes:['/connect','/monitor','/settings','/dashboard'],route:'/connect',revision:0});
    deliver({kind:'presentation.navigate',pv:1,channel:'C'.repeat(43),document:'D'.repeat(43),request:'N'.repeat(43),
        sequence:1,expectedRevision:0,route:'/monitor'});
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(sent.slice(1).map(message=>message.kind), ['presentation.result','presentation.state']);
    assert.equal(sent[1].status,'applied'); assert.equal(sent[1].revision,1); assert.equal(sent[1].route,'/monitor');
    assert.deepEqual(router.state,{route:'/monitor',revision:1});
    assert.equal(events.some(event=>/trust|grant|authorization/i.test(JSON.stringify(event))),false);
    const count = sent.length;
    deliver({kind:'presentation.navigate',pv:1,channel:'C'.repeat(43),document:'D'.repeat(43),request:'N'.repeat(43),
        sequence:1,expectedRevision:0,route:'/monitor'});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(sent.length,count+1); assert.equal(sent.at(-1).kind,'presentation.result');
    assert.equal(router.state.revision,1);
    receiver.close(); router.close();
});

test('Desk Presentation rejects wrong channel, origin, source, document and duplicate fields without replies', () => {
    const env = fakeWindow(), peer = {}, sent = [], router = createDeskRouter(/** @type {any} */ (env)); router.start();
    const receiver = createPresentationReceiver({channel:'C'.repeat(43),peerOrigin:'https://office.example',peerWindow:/** @type {any} */ (peer),
        documentToken:'D'.repeat(43),router,send:bytes=>sent.push(bytes)});
    const discover = JSON.stringify({kind:'presentation.discover',pv:1,channel:'C'.repeat(43),request:'R'.repeat(43),versions:[1]});
    receiver.accept(/** @type {any} */ ({source:{},origin:'https://office.example',data:discover}));
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://evil.example',data:discover}));
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:discover.replace('"pv":1','"pv":1,"pv":1')}));
    receiver.accept(/** @type {any} */ ({source:peer,origin:'https://office.example',data:JSON.stringify({...JSON.parse(discover),channel:'X'.repeat(43)})}));
    assert.equal(sent.length,0);
    receiver.close(); router.close();
});
