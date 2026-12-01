import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadinessGate, createDeskReadinessResponder} from '../../web/readiness.mjs';

test('Desk handoff waits for Runtime, Resource readiness and completed mount, then reveals once', () => {
    let reveals=0;
    const gate=createReadinessGate(()=>{reveals++;});
    gate.presentationReady();
    gate.mountComplete();
    assert.equal(reveals,0);
    gate.runtimeReady();
    assert.equal(reveals,1);
    gate.runtimeReady();
    gate.presentationReady();
    gate.mountComplete();
    assert.equal(reveals,1);
});
test('Desk handoff does not reveal on an incomplete Resource presentation', () => {
    let reveals=0;
    const gate=createReadinessGate(()=>{reveals++;});
    gate.runtimeReady();
    gate.mountComplete();
    assert.equal(reveals,0);
});

test('embedded Desk answers only the requesting trusted Office after Runtime and presentation are ready', () => {
    /** @type {Map<string,(event:any)=>void>} */ const listeners = new Map();
    /** @type {{data:any;origin:string}[]} */ const sent = [];
    const parent = {postMessage:(/** @type {any} */ data,/** @type {string} */ origin)=>sent.push({data,origin})};
    const windowObject = {parent, addEventListener:(/** @type {string} */ name,/** @type {(event:any)=>void} */ fn)=>listeners.set(name,fn),
        removeEventListener:(/** @type {string} */ name)=>listeners.delete(name)};
    const responder = createDeskReadinessResponder({windowObject, trustedOfficeOrigins:['https://garage.example','https://star.example'],
        cryptoObject:{getRandomValues(/** @type {Uint8Array} */ bytes){bytes.fill(1);return bytes;}}});
    const request = {type:'pde.desk.readiness.request',v:1,request:'A'.repeat(42)+'A'};
    const deliver = (/** @type {any} */ source,/** @type {string} */ origin,/** @type {any} */ data=request) => listeners.get('message')?.({source,origin,data});
    deliver({},'https://garage.example');
    deliver(parent,'https://evil.example');
    deliver(parent,'https://star.example',{...request,extra:true});
    responder.runtimeReady();
    deliver(parent,'https://star.example',request);
    assert.equal(sent.length,0);
    responder.presentationReady();
    assert.deepEqual(sent,[{origin:'https://star.example',data:{type:'pde.desk.readiness.response',v:1,
        request:request.request,status:'ready',reason:null}}],'only the requesting Office receives a response');
    responder.close();
});

test('standalone Desk readiness responder installs no message listener', () => {
    let listeners=0;
    /** @type {any} */ const windowObject={parent:null,addEventListener(){listeners++;},removeEventListener(){}};
    windowObject.parent=windowObject;
    const responder=createDeskReadinessResponder({windowObject,trustedOfficeOrigins:[]});
    assert.equal(listeners,0);
    responder.close();
});

test('Desk reports a known Runtime initialization failure to its correlated requester',()=>{
    /** @type {Map<string,(event:any)=>void>} */ const listeners=new Map();
    /** @type {{data:any;origin:string}[]} */ const sent=[];
    const parent={postMessage:(/** @type {any} */ data,/** @type {string} */ origin)=>sent.push({data,origin})};
    const windowObject={parent,addEventListener:(/** @type {string} */ name,/** @type {(event:any)=>void} */ fn)=>listeners.set(name,fn),
        removeEventListener:(/** @type {string} */ name)=>listeners.delete(name)};
    const responder=createDeskReadinessResponder({windowObject,trustedOfficeOrigins:['https://office.example'],logger:{info(){}}});
    const request='B'.repeat(42)+'A';
    listeners.get('message')?.({source:parent,origin:'https://office.example',data:{type:'pde.desk.readiness.request',v:1,request}});
    responder.fail('runtime-initialization');
    assert.deepEqual(sent,[{origin:'https://office.example',data:{type:'pde.desk.readiness.response',v:1,request,
        status:'failed',reason:'runtime-initialization'}}]);
    responder.close();
});
