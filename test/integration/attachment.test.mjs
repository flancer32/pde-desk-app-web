import test from 'node:test';
import assert from 'node:assert/strict';
import {installOfficeBridge} from '../../web/attachment.mjs';

test('only the approved parent/origin obtains a live Desk port; one request failure preserves it',async()=>{
    let listener; const parent = {}; const events = [], deliveries = [];
    const windowObject = {parent,addEventListener(_,fn){listener=fn;},removeEventListener(){}};
    const desk = {deskId:'desk-one',publicJwk:{x:'pinned'},snapshot:()=>({attachments:[]}),
        async attach(input){events.push(input);},openCommunication(d){deliveries.push(d);},closeCommunication(){},
        async receive(compact){if(compact==='bad')throw Error('invalid'); return 'signed-result';}};
    let approved=0;
    const bridge=installOfficeBridge({desk,windowObject,trustedOfficeOrigins:['https://office.test'],approveAttachment:async()=>{approved++;return true;}});
    const sent=[]; const port={postMessage(m){sent.push(m);},start(){},close(){}};
    const event={source:parent,origin:'https://office.test',ports:[port],data:{type:'pde.attach',office:'office-one',desk:'echo',communication:'port-one'}};
    listener({...event,origin:'https://attacker.test'}); await new Promise(resolve=>setImmediate(resolve));
    assert.equal(approved,0);
    listener(event); await new Promise(resolve=>setImmediate(resolve));
    assert.equal(approved,1); assert.equal(sent[0].type,'pde.attached'); assert.equal(deliveries.length,1);
    await port.onmessage({data:{id:'one',content:'bad'}});
    assert.equal(sent[1].error,'Desk request rejected');
    await port.onmessage({data:{id:'two',content:'signed-request'}});
    assert.equal(sent[2].content,'signed-result'); bridge.close();
});
