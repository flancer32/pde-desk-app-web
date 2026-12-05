import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskBootstrapResponder} from '../../web/bootstrap.mjs';

const deskId='123e4567-e89b-42d3-a456-426614174000';
/** @param {number} byte */ const token=(byte)=>Buffer.alloc(32,byte).toString('base64url');

/** @returns {{windowObject:any;parent:any;listeners:Map<string,any>;sent:any[]}} */
function fixture(){
    const listeners=new Map();
    /** @type {any[]} */ const sent=[];
    const parent={postMessage(/** @type {any} */ data,/** @type {string} */ origin){sent.push({data,origin});}};
    const windowObject={parent,addEventListener(/** @type {string} */ name,/** @type {any} */ listener){listeners.set(name,listener);},
        /** @param {string} name */ removeEventListener(name){listeners.delete(name);},
        /** @param {any} event */
        dispatch(event){listeners.get('message')?.(event);}};
    return {windowObject,parent,listeners,sent};
}

test('Desk bootstrap is installed before Runtime and responds with its candidate identity independently of UI',()=>{
    const f=fixture();
    const responder=createDeskBootstrapResponder({windowObject:f.windowObject,trustedOfficeOrigins:['https://office.example'],
        logger:{info(){}}});
    const request={type:'pde.desk.bootstrap.request',v:1,request:token(7)};
    f.windowObject.dispatch({source:f.parent,origin:'https://office.example',data:request,ports:[]});
    assert.equal(f.sent.length,0,'Desk waits until its PDE Runtime exposes installation identity');
    responder.runtimeReady(deskId);
    assert.deepEqual(f.sent,[{data:{type:'pde.desk.bootstrap.response',v:1,request:token(7),deskId},origin:'https://office.example'}]);
    responder.close();
});

test('Desk bootstrap accepts only one exact-origin parent request with canonical fields and no port',()=>{
    const f=fixture();
    const responder=createDeskBootstrapResponder({windowObject:f.windowObject,trustedOfficeOrigins:['https://office.example'],
        logger:{info(){}}});
    const request={type:'pde.desk.bootstrap.request',v:1,request:token(8)};
    f.windowObject.dispatch({source:{},origin:'https://office.example',data:request,ports:[]});
    f.windowObject.dispatch({source:f.parent,origin:'https://evil.example',data:request,ports:[]});
    f.windowObject.dispatch({source:f.parent,origin:'https://office.example',data:{...request,extra:true},ports:[]});
    f.windowObject.dispatch({source:f.parent,origin:'https://office.example',data:{...request,request:'not-a-token'},ports:[]});
    f.windowObject.dispatch({source:f.parent,origin:'https://office.example',data:request,ports:[{}]});
    responder.runtimeReady(deskId);
    assert.equal(f.sent.length,0,'invalid events never arm a response');
    f.windowObject.dispatch({source:f.parent,origin:'https://office.example',data:request,ports:[]});
    f.windowObject.dispatch({source:f.parent,origin:'https://office.example',data:{...request,request:token(9)},ports:[]});
    responder.runtimeReady(deskId);
    assert.equal(f.sent.length,1,'only the first valid parent request is answered');
    assert.deepEqual(f.sent[0],{data:{type:'pde.desk.bootstrap.response',v:1,request:token(8),deskId},origin:'https://office.example'});
    responder.close();
});

test('standalone Desk never responds to a parent bootstrap request',()=>{
    const listeners=new Map();
    /** @type {any} */ const windowObject={parent:null,addEventListener(/** @type {string} */ name,/** @type {any} */ listener){listeners.set(name,listener);},
        removeEventListener(/** @type {string} */ name){listeners.delete(name);}};
    windowObject.parent=windowObject;
    const responder=createDeskBootstrapResponder({windowObject,trustedOfficeOrigins:['https://office.example'],logger:{info(){}}});
    responder.runtimeReady(deskId);
    assert.equal(listeners.has('message'),false);
    responder.close();
});

