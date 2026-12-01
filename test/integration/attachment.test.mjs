import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createWire} from '../Runtime.mjs';
import {installOfficeBridge} from '../../web/attachment.mjs';
import {verifyGateDeskTrustEvidence} from '../../web/gate-trust.mjs';

const wire = createWire({crypto:globalThis.crypto});
const transcript = (value, role) => new TextEncoder().encode(JSON.stringify(['pde.office-desk.attach.v1', role, value.office,
    value.desk, value.deskId, value.communication, value.nonceOffice, value.nonceDesk]));

function setup({identity, officePublicJwk, approve = async () => true, prior = null,logger,clientId = null,wireService=wire,
    cryptoObject=globalThis.crypto,onBindingOpen=()=>{},onBindingClose=()=>{},postMessage,
    initialGates = [],initialGateOrigins = [],initialGateHistory = [],initialAttachmentHistory=[],historyMode='complete',trustGateHook = null}) {
    const listeners=new Map(),parent = {}, events = [], deliveries = [], sent = [];
    /** @type {string[]} */ const received = [];
    const officeId='11111111-1111-4111-8111-111111111111';
    let attachmentRevision=prior?.relationshipRevision??0,portClosed=false;
    const attachments = prior ? [{...prior,relationshipRevision:prior.relationshipRevision??0}] : [], gates=[...initialGates],gateOrigins=[...initialGateOrigins],attachmentHistory=[...initialAttachmentHistory],gateHistory=[...initialGateHistory],trustCalls=[],
        consumers=[{office:prior?.office??'11111111-1111-4111-8111-111111111111',desk:'echo',permissions:['read'],removed:false,detached:false}];
    const windowObject = {parent,location:{origin:'https://desk.test'},addEventListener(type,fn) {listeners.set(type,fn);}, removeEventListener(type,fn){if(listeners.get(type)===fn)listeners.delete(type);}};
    const desk = {deskId:'11111111-1111-4111-8111-222222222222', snapshot:()=>({historyMode,attachments:attachments.map(({validateCurrent,...item})=>({...item})),
        gates:structuredClone(gates),
        gateOrigins:structuredClone(gateOrigins),attachmentHistory:structuredClone(attachmentHistory),gateHistory:structuredClone(gateHistory),
        consumers:structuredClone(consumers),attachmentRevision}),
        async attach(input) {events.push(input);const relationshipRevision=++attachmentRevision;attachments.push({...input,relationshipRevision});
            attachmentHistory.push({office:input.office,desk:input.desk,generation:relationshipRevision,state:'active'});return relationshipRevision;},
        async replaceAttachment(input) {events.push({replaceAttachment:input});const current=attachments.find(item=>item.office===input.office);
            if(!current||current.relationshipRevision!==input.expectedRelationshipRevision)throw Error('Office attachment relationship changed');
            if(current.origin!==undefined&&current.origin!==input.origin)throw Error('Office attachment origin changed');
            if(current.officePublicJwk&&current.officePublicJwk.x!==input.officePublicJwk.x)throw Error('Office attachment key changed');
            const relationshipRevision=++attachmentRevision;Object.assign(current,{label:input.label,origin:input.origin,
                officePublicJwk:input.officePublicJwk,relationshipRevision});
            attachmentHistory.push({office:input.office,desk:input.desk,generation:relationshipRevision,state:'active'});return relationshipRevision;},
        async bindOfficeKey(office, publicJwk) {events.push({bindOfficeKey:office,publicJwk}); attachments[0].officePublicJwk=publicJwk; return attachments[0].relationshipRevision ?? 0;},
        async trustGate(publicJwk,options) {const gate=await wire.thumbprint(publicJwk);trustCalls.push({publicJwk,options});const hook=trustGateHook?.({publicJwk,options});if(hook)await hook;
            const currentGateState={gates,gateOrigins,gateHistory};
            if(options?.expectedGateState&&JSON.stringify(currentGateState)!==JSON.stringify({gates:options.expectedGateState.gates,
                gateOrigins:options.expectedGateState.gateOrigins,gateHistory:options.expectedGateState.gateHistory}))
                throw Error('Desk Gate state changed before trust commit');
            if(options?.validateCurrent && options.validateCurrent()!==true) throw Error('stale trust attempt');
            gates.push({gate,publicJwk});gateOrigins.push({origin:options.origin,gate});return gate;},
        activateCommunication(delivery,{expectedRelationshipRevision,validateCurrent,publish}) {
            const current=attachments.find(item=>item.office===delivery.office),history=attachmentHistory.filter(item=>item.office===delivery.office).at(-1);
            if(!current||current.desk!==delivery.desk||current.relationshipRevision!==expectedRelationshipRevision||history?.state!=='active'||
                history.desk!==delivery.desk||validateCurrent?.()!==true)throw Error('saved Desk attachment changed');
            const result=publish();deliveries.push(delivery);return result;
        },
        openCommunication(d) {deliveries.push(d);}, closeCommunication(){},
        async receive(compact) {received.push(compact); if(compact==='bad') throw Error('invalid'); return 'signed-result';}};
    const bridge=installOfficeBridge({desk,identity,wire:wireService,crypto:cryptoObject,windowObject,trustedOfficeOrigins:['https://office.test'],
        approveAttachment:approve,logger,onBindingOpen,onBindingClose});
    /** @type {any} */ const port={onmessage:null,postMessage(m){postMessage?.(m);sent.push(m);},start(){},close(){portClosed=true;}};
    const event={source:parent,origin:'https://office.test',ports:[port],runtimeClientId:clientId,data:{type:'pde.attach',office:officeId,desk:'echo',deskId:'11111111-1111-4111-8111-222222222222',
        label:'Echo',communication:crypto.randomUUID(),nonceOffice:crypto.randomUUID(),publicJwk:officePublicJwk}};
    return {bridge,desk,identity,events,deliveries,sent,received,port,event,trustCalls,attachments,attachmentHistory,gateHistory,gates,gateOrigins,
        consumers,receive(value){listeners.get('message')?.(value);},setAttachmentRevision(value){attachmentRevision=value;if(attachments[0])attachments[0].relationshipRevision=value;},
        get portClosed(){return portClosed;}};
}

async function approveChallenge(subject, officeIdentity, edit = value => value, beforeProof = async () => {}, afterProof = async () => {}) {
    subject.receive(subject.event);
    for (let i=0; i<100 && !subject.sent.length; i++) await new Promise(resolve=>setTimeout(resolve,5));
    const challenge=subject.sent[0];
    if (challenge?.type !== 'pde.attach.challenge') return;
    assert.equal(await crypto.subtle.verify('Ed25519',
        await crypto.subtle.importKey('jwk',subject.identity.publicJwk,'Ed25519',false,['verify']),
        challenge.proof,transcript(challenge,'desk')),true);
    const proof={type:'pde.attach.proof', office:challenge.office, desk:challenge.desk, deskId:challenge.deskId,
        communication:challenge.communication, nonceOffice:challenge.nonceOffice, nonceDesk:challenge.nonceDesk,
        publicJwk:officeIdentity.publicJwk};
    proof.proof=await crypto.subtle.sign('Ed25519',officeIdentity.privateKey,transcript(edit(proof),'office'));
    await beforeProof();
    subject.port.onmessage({data:edit(proof)});
    await afterProof(subject,proof);
    for (let i=0; i<100 && !subject.sent.some(item=>item.type==='pde.attached'||item.type==='pde.attach.refused'); i++)
        await new Promise(resolve=>setTimeout(resolve,5));
}

/** Complete the signed F7 v2 exchange against a Desk bridge. */
async function approveF7Challenge(subject, officeIdentity, gateIdentity, {duplicateEvidence=false,evidencePorts=[],proofPorts=[]} = {}) {
    const account=crypto.randomUUID(),gate=await wire.thumbprint(gateIdentity.publicJwk),officeOrigin=subject.event.origin,event={...subject.event.data,v:2,gate,account};
    subject.receive({...subject.event,data:event});
    for(let i=0;i<100&&!subject.sent.some(value=>value.type==='pde.attach.pending');i++)await new Promise(resolve=>setTimeout(resolve,2));
    const pending=subject.sent.find(value=>value.type==='pde.attach.pending');assert.ok(pending);
    const issuedAt=Date.now(),expiresAt=issuedAt+30000,challengeId=crypto.randomUUID(),nonce=randomBytes(32).toString('base64url'),
        officeId=event.office,deskId=event.deskId,publicJwk={kty:'OKP',crv:'Ed25519',x:gateIdentity.publicJwk.x},publisherProof={purpose:'desk-trust-v1',challengeId,
            origin:officeOrigin,gate,account,officeId,deskId,attempt:pending.attempt,nonce,issuedAt,expiresAt,publicJwk};
    publisherProof.signature=Buffer.from(await crypto.subtle.sign('Ed25519',gateIdentity.privateKey,new TextEncoder().encode(JSON.stringify([
        'pde.gate.desk-trust.v1',challengeId,officeOrigin,gate,account,officeId,deskId,pending.attempt,nonce,issuedAt,expiresAt])))).toString('base64url');
    await verifyGateDeskTrustEvidence({identity:{id:gate,publicJwk},proof:publisherProof,
        expected:{origin:officeOrigin,officeId,deskId,account,attempt:pending.attempt},wire});
    const evidenceMessage={data:{...pending,type:'pde.attach.evidence',identity:{id:gate,publicJwk},proof:publisherProof}};
    subject.port.onmessage({...evidenceMessage,ports:evidencePorts});
    if(duplicateEvidence) subject.port.onmessage(evidenceMessage);
    if(evidencePorts.length){
        for(let i=0;i<100&&!subject.sent.some(value=>value.type==='pde.attach.refused');i++)await new Promise(resolve=>setTimeout(resolve,2));
        return;
    }
    if(duplicateEvidence){
        for(let i=0;i<100&&!subject.sent.some(value=>value.type==='pde.attach.refused');i++)await new Promise(resolve=>setTimeout(resolve,2));
        return;
    }
    const officeKeyThumbprint=await wire.thumbprint(officeIdentity.publicJwk),deskKeyThumbprint=await wire.thumbprint(subject.identity.publicJwk),
        transcriptV2=role=>new TextEncoder().encode(JSON.stringify(['pde.office-desk.attach.v2',role,gate,account,officeId,event.desk,deskId,pending.communication,
            pending.nonceOffice,pending.nonceDesk,pending.attempt,challengeId,nonce,officeKeyThumbprint,deskKeyThumbprint]));
    for(let i=0;i<100&&!subject.sent.some(value=>value.type==='pde.attach.challenge'&&value.v===2);i++)await new Promise(resolve=>setTimeout(resolve,2));
    const challenge=subject.sent.find(value=>value.type==='pde.attach.challenge'&&value.v===2);assert.ok(challenge,subject.sent.map(value=>value.type).join(','));
    const proof=Buffer.from(await crypto.subtle.sign('Ed25519',officeIdentity.privateKey,transcriptV2('office'))).toString('base64url');
    subject.port.onmessage({data:{type:'pde.attach.proof',v:2,office:officeId,desk:event.desk,deskId,communication:pending.communication,
        nonceOffice:pending.nonceOffice,nonceDesk:pending.nonceDesk,attempt:pending.attempt,publisherChallengeId:challengeId,publicJwk:officeIdentity.publicJwk,proof},ports:proofPorts});
    for(let i=0;i<100&&!subject.sent.some(value=>value.type==='pde.attached'||value.type==='pde.attach.refused');i++)await new Promise(resolve=>setTimeout(resolve,2));
}

test('Person-approved, mutually authenticated attachment binds Office key before opening Desk channel',async()=>{
    const office=await wire.createIdentity(), deskIdentity=await wire.createIdentity();
    let approved;
    const records=[],logger={forSource(source){return {error(message,data){records.push({source,message,data});}};}};
    const subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,approve:async value=>(approved=value,true),logger});
    // An untrusted origin cannot reach approval or Desk state.
    subject.receive({...subject.event,origin:'https://attacker.test'});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(subject.sent.length,0); assert.equal(subject.events.length,0);
    await approveChallenge(subject,office);
    assert.equal(approved.publicJwk.x,office.publicJwk.x);
    assert.equal(subject.events[0].officePublicJwk.x,office.publicJwk.x);
    assert.equal(subject.deliveries.length,1); assert.equal(subject.sent.at(-1).type,'pde.attached');
    const bridge=subject.bridge;
    await subject.port.onmessage({data:{id:'one',content:'bad'}});
    assert.equal(subject.sent.at(-1).error,'Desk request could not be completed');
    assert.deepEqual(records,[{source:'Pde_Desk_Web_Attachment',message:'Gate request was rejected by Desk.',data:{stage:'desk.receive',
        office:subject.event.data.office,desk:'echo',type:'invalid',outcome:'rejected',errorName:'Error'}}]);
    const gateIdentity = await wire.createIdentity(), gate=await wire.thumbprint(gateIdentity.publicJwk),
        request = await wire.sign(wire.message('discovery.request', {gate,account:crypto.randomUUID(),office:subject.event.data.office,
            consumer:crypto.randomUUID(),desk:'echo'}, {deskId:subject.desk.deskId}), gateIdentity);
    await subject.port.onmessage({data:{id:'two',content:request}});
    assert.equal(subject.sent.at(-1).content,'signed-result'); bridge.close();
});

test('a surviving pinned attachment reconnects with fresh proof and no Person approval',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),
        prior={office:'11111111-1111-4111-8111-111111111111',desk:'echo',label:'Echo',
            officePublicJwk:office.publicJwk,relationshipRevision:1},
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,
            approve:async()=>{throw Error('saved attachment must not request Person approval');}});
    await approveChallenge(subject,office);
    assert.equal(subject.events.length,0,'a surviving attachment and its pin remain unchanged');
    assert.equal(subject.deliveries.length,1);
    assert.equal(subject.sent.at(-1).type,'pde.attached');
    subject.bridge.close();
});

test('F7 v2 rejects the retired savedReconnect request field',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior:{office:'11111111-1111-4111-8111-111111111111',
            desk:'echo',label:'Echo',officePublicJwk:office.publicJwk,relationshipRevision:1}});
    subject.receive({...subject.event,data:{...subject.event.data,v:2,gate:'gate-id',account:crypto.randomUUID(),savedReconnect:true}});
    await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(subject.sent.at(-1)?.type,'pde.attach.refused');
    assert.equal(subject.events.length,0);assert.equal(subject.trustCalls.length,0);assert.equal(subject.deliveries.length,0);
    subject.bridge.close();
});

test('F7 v2 evidence and proof cannot transfer additional ports',async()=>{
    for(const frame of ['evidence','proof']){
        const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),gate=await wire.createIdentity(),
            subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,approve:async()=>true});
        await approveF7Challenge(subject,office,gate,frame==='evidence'?{evidencePorts:[{}]}:{proofPorts:[{}]});
        assert.equal(subject.sent.at(-1)?.type,'pde.attach.refused',`${frame} port transfer must fail closed`);
        assert.equal(subject.events.length,0);assert.equal(subject.trustCalls.length,0);assert.equal(subject.deliveries.length,0);
        subject.bridge.close();
    }
});

test('explicit F7 Add replaces an originless legacy relationship after fresh proof without reviving Consumer authority',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),gate=await wire.createIdentity(),
        officeId='11111111-1111-4111-8111-111111111111',prior={office:officeId,desk:'echo',label:'Echo',
            officePublicJwk:office.publicJwk,relationshipRevision:7},originalRevision=prior.relationshipRevision,
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,
            initialAttachmentHistory:[{office:officeId,desk:'echo',generation:7,state:'active'}],
            approve:async()=>{assert.fail('matching Office key does not require a separate Desk approval');}}),
        beforeConsumers=structuredClone(subject.consumers);
    await approveF7Challenge(subject,office,gate);
    const replaced=subject.attachments.find(item=>item.office===officeId);
    assert.equal(replaced.origin,subject.event.origin,'the Desk records only the validated Office event origin');
    assert.ok(replaced.relationshipRevision>originalRevision);
    assert.deepEqual(subject.attachmentHistory.at(-1),{office:officeId,desk:'echo',generation:replaced.relationshipRevision,state:'active'});
    assert.deepEqual(subject.consumers,beforeConsumers,'Add does not revive or rewrite Consumer authority');
    assert.ok(subject.events.some(item=>item.replaceAttachment),'F7 uses the atomic relationship replacement operation');
    subject.bridge.close();
});

test('explicit F7 Add cannot replace a relationship pinned to another Office origin',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),gate=await wire.createIdentity(),
        officeId='11111111-1111-4111-8111-111111111111',prior={office:officeId,desk:'echo',label:'Echo',
            origin:'https://old-office.test',officePublicJwk:office.publicJwk,relationshipRevision:7},
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,
            initialAttachmentHistory:[{office:officeId,desk:'echo',generation:7,state:'active'}]}),
        before=structuredClone(prior),beforeConsumers=structuredClone(subject.consumers);
    await approveF7Challenge(subject,office,gate);
    assert.equal(subject.sent.at(-1)?.type,'pde.attach.refused');
    assert.deepEqual(subject.attachments[0],before,'conflicting saved origin remains unchanged');
    assert.deepEqual(subject.consumers,beforeConsumers);
    assert.equal(subject.deliveries.length,0);
    assert.equal(subject.trustCalls.length,0,'Desk Gate trust is not committed for a rejected relationship replacement');
    subject.bridge.close();
});

test('fresh F7 Add completes a residual v4 Desk record without an origin, key, or history',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),gate=await wire.createIdentity(),
        officeId='11111111-1111-4111-8111-111111111111',prior={office:officeId,desk:'echo',label:'Echo',relationshipRevision:7},
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,historyMode:'legacy-unknown',
            approve:async approval=>approval.continuity==='first-authenticated-key'}),beforeConsumers=structuredClone(subject.consumers);
    await approveF7Challenge(subject,office,gate);
    const replaced=subject.attachments.find(item=>item.office===officeId);
    assert.equal(replaced.origin,subject.event.origin);
    assert.equal(replaced.officePublicJwk.x,office.publicJwk.x);
    assert.ok(replaced.relationshipRevision>0);
    assert.deepEqual(subject.attachmentHistory.at(-1),{office:officeId,desk:'echo',generation:replaced.relationshipRevision,state:'active'});
    assert.deepEqual(subject.consumers,beforeConsumers);
    assert.ok(subject.events.some(item=>item.replaceAttachment));
    subject.bridge.close();
});

test('post-replacement Gate failure closes the old Desk binding before refusing the new Add',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),firstGate=await wire.createIdentity(),nextGate=await wire.createIdentity();
    let rejectTrust=false;
    const subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,trustGateHook:()=>rejectTrust?Promise.reject(Error('Gate trust unavailable')):null});
    await approveF7Challenge(subject,office,firstGate);
    assert.equal(subject.sent.at(-1)?.type,'pde.attached');
    const oldPort=subject.port;
    let newPortClosed=false;
    const newPort={onmessage:null,postMessage(message){subject.sent.push(message);},start(){},close(){newPortClosed=true;}};
    subject.sent.length=0;subject.port=newPort;subject.event.ports=[newPort];rejectTrust=true;
    await approveF7Challenge(subject,office,nextGate);
    assert.equal(subject.portClosed,true,'the old browser binding is closed after the replacement commit');
    assert.equal(newPortClosed,true,'the failed F7 attempt is closed');
    assert.equal(subject.sent.at(-1)?.type,'pde.attach.refused');
    assert.equal(subject.deliveries.length,1,'the old channel is not published as the replacement');
    subject.bridge.close();
});

test('failed attached confirmation rolls back the newly published Desk binding',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),gate=await wire.createIdentity(),
        officeId='11111111-1111-4111-8111-111111111111',prior={office:officeId,desk:'echo',label:'Echo',
            officePublicJwk:office.publicJwk,relationshipRevision:7},opened=[],closed=[],
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,
            initialAttachmentHistory:[{office:officeId,desk:'echo',generation:7,state:'active'}],
            onBindingOpen:value=>opened.push(value),onBindingClose:value=>closed.push(value),
            postMessage:message=>{if(message.type==='pde.attached')throw Error('Office attachment port is closed');}});
    await approveF7Challenge(subject,office,gate);
    assert.equal(subject.sent.at(-1)?.type,'pde.attach.refused');
    assert.equal(opened.length,1);
    assert.equal(closed.length,1,'failed publication removes the browser endpoint binding');
    assert.equal(subject.deliveries.length,0,'failed publication does not activate the Desk channel');
    subject.bridge.close();
});

test('offline pde.reconnect v1 challenges only the exact saved Office pin and leaves authority unchanged',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),
        prior={office:'11111111-1111-4111-8111-111111111111',desk:'echo',label:'Echo',origin:'https://office.test',officePublicJwk:office.publicJwk,
            relationshipRevision:7},
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,
            initialAttachmentHistory:[{office:prior.office,desk:'echo',generation:7,state:'active'}],historyMode:'legacy-unknown',
            approve:async()=>{assert.fail('offline reconnect must not prompt');},
            initialGates:[],initialGateOrigins:[]}),
        beforeAttachments=structuredClone(subject.attachments),beforeGates=structuredClone(subject.gates),beforeGateOrigins=structuredClone(subject.gateOrigins),
        beforeConsumers=structuredClone(subject.consumers),
        communication=crypto.randomUUID(),nonceOffice=crypto.randomUUID();
    subject.receive({...subject.event,ports:[subject.port],data:{type:'pde.reconnect',v:1,office:prior.office,desk:'echo',deskId:subject.desk.deskId,
        communication,nonceOffice,publicJwk:office.publicJwk}});
    await new Promise(resolve=>setTimeout(resolve,20));

    assert.equal(subject.sent.at(-1)?.type,'pde.reconnect.challenge','the Desk must answer the closed offline protocol');
    assert.deepEqual(Object.keys(subject.sent.at(-1)).sort(),
        ['communication','desk','deskId','nonceDesk','nonceOffice','office','proof','publicJwk','type','v'].sort());
    assert.equal(subject.sent.at(-1).v,1);
    assert.equal(subject.sent.at(-1).publicJwk.x,deskIdentity.publicJwk.x);
    assert.notEqual(subject.sent.at(-1).nonceDesk,nonceOffice);
    const challenge=subject.sent.at(-1),officeOrigin='https://office.test',deskOrigin='https://desk.test',
        officeThumbprint=await wire.thumbprint(office.publicJwk),deskThumbprint=await wire.thumbprint(deskIdentity.publicJwk),
        tuple={office:prior.office,desk:'echo',deskId:subject.desk.deskId,communication,nonceOffice,nonceDesk:challenge.nonceDesk},
        transcript=role=>new TextEncoder().encode(JSON.stringify(['pde.office-desk.reconnect.v1',role,officeOrigin,deskOrigin,
            tuple.office,tuple.desk,tuple.deskId,tuple.communication,tuple.nonceOffice,tuple.nonceDesk,officeThumbprint,deskThumbprint]));
    assert.equal(await crypto.subtle.verify('Ed25519',await crypto.subtle.importKey('jwk',deskIdentity.publicJwk,'Ed25519',false,['verify']),
        Buffer.from(challenge.proof,'base64url'),transcript('desk')),
    true,'the challenge proves possession of the Desk identity pinned by Office');
    assert.equal(subject.deliveries.length,0,'the channel is not active before Office proves its pinned key');
    const officeProof=Buffer.from(await crypto.subtle.sign('Ed25519',office.privateKey,transcript('office'))).toString('base64url');
    subject.port.onmessage({data:{type:'pde.reconnect.proof',v:1,...tuple,proof:officeProof}});
    await new Promise(resolve=>setTimeout(resolve,20));
    assert.equal(subject.sent.at(-1)?.type,'pde.reconnect.ready');
    assert.equal(subject.deliveries.length,1,'Desk activates only after verifying the pinned Office proof');
    assert.deepEqual(subject.attachments,beforeAttachments);
    assert.deepEqual(subject.gates,beforeGates);
    assert.deepEqual(subject.gateOrigins,beforeGateOrigins);
    assert.deepEqual(subject.consumers,beforeConsumers,'offline reconnect cannot change Consumer permissions');
    assert.equal(subject.events.length,0,'reconnect cannot create or replace an attachment');
    assert.equal(subject.trustCalls.length,0,'reconnect cannot create Gate trust');
    assert.equal(subject.deliveries.length,1,'the verified offline channel is active without changing saved authority');
    subject.bridge.close();
});

test('offline reconnect reports an unknown saved Office origin as a bounded refusal',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),records=[],officeId='11111111-1111-4111-8111-111111111111',
        prior={office:officeId,desk:'echo',label:'Echo',officePublicJwk:office.publicJwk,relationshipRevision:1},
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,
            initialAttachmentHistory:[{office:officeId,desk:'echo',generation:1,state:'active'}]});
    const message={type:'pde.reconnect',v:1,office:officeId,desk:'echo',deskId:subject.desk.deskId,communication:crypto.randomUUID(),
        nonceOffice:crypto.randomUUID(),publicJwk:office.publicJwk};
    subject.receive({...subject.event,data:message,reportDiagnostic:record=>records.push(record)});
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(records.map(({stage,outcome,reason})=>({stage,outcome,reason})),[
        {stage:'request',outcome:'refused',reason:'saved-attachment-mismatch'},
    ]);
    assert.equal(subject.sent.length,0,'Desk refuses without changing its saved relationship or opening a reconnect channel');
    assert.equal(subject.attachments[0].origin,undefined,'unknown origin remains unknown until an authorized re-establishment');
    subject.bridge.close();
});

test('offline reconnect rejection traffic cannot exhaust valid attempt diagnostics',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),records=[],officeId='11111111-1111-4111-8111-111111111111',
        prior={office:officeId,desk:'echo',label:'Echo',origin:'https://office.test',officePublicJwk:office.publicJwk,relationshipRevision:7},
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,
            initialAttachmentHistory:[{office:officeId,desk:'echo',generation:7,state:'active'}],
            logger:{forSource:()=>({info(_prefix,message){records.push(message);},error(){}})},
            wireService:{thumbprint:async()=>{throw Error('diagnostic test stop');}}});
    for(let i=0;i<40;i++)subject.receive({...subject.event,ports:[],data:{type:'pde.reconnect',v:1}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.ok(records.length<=32,'rejected traffic diagnostics remain bounded');

    const message={type:'pde.reconnect',v:1,office:officeId,desk:'echo',deskId:subject.desk.deskId,
        communication:crypto.randomUUID(),nonceOffice:crypto.randomUUID(),publicJwk:office.publicJwk};
    subject.receive({...subject.event,data:message});
    await new Promise(resolve=>setImmediate(resolve));
    assert.ok(records.some(item=>item.component==='desk.offline-reconnect'&&item.stage==='request'&&item.outcome==='accepted'),
        'a valid attempt remains observable after rejected traffic');
    assert.ok(records.some(item=>item.component==='desk.offline-reconnect'&&item.stage==='channel'&&item.outcome==='failed'),
        'valid attempt phase diagnostics are not suppressed by the rejected-traffic budget');
    assert.ok(records.filter(item=>item.component==='desk.offline-reconnect'&&item.outcome==='refused').length<=32);
    subject.bridge.close();
});

test('offline reconnect rejects transferred ports on the post-challenge Office proof',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),
        prior={office:'11111111-1111-4111-8111-111111111111',desk:'echo',label:'Echo',origin:'https://office.test',officePublicJwk:office.publicJwk,
            relationshipRevision:7},
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,
            initialAttachmentHistory:[{office:prior.office,desk:'echo',generation:7,state:'active'}],
            approve:async()=>{assert.fail('offline reconnect must not prompt');}}),
        communication=crypto.randomUUID(),nonceOffice=crypto.randomUUID();
    subject.receive({...subject.event,ports:[subject.port],data:{type:'pde.reconnect',v:1,office:prior.office,desk:'echo',deskId:subject.desk.deskId,
        communication,nonceOffice,publicJwk:office.publicJwk}});
    await new Promise(resolve=>setTimeout(resolve,20));
    const challenge=subject.sent.at(-1),nonceDesk=challenge.nonceDesk,
        officeThumbprint=await wire.thumbprint(office.publicJwk),deskThumbprint=await wire.thumbprint(deskIdentity.publicJwk),
        transcript=new TextEncoder().encode(JSON.stringify(['pde.office-desk.reconnect.v1','office','https://office.test','https://desk.test',
            prior.office,'echo',subject.desk.deskId,communication,nonceOffice,nonceDesk,officeThumbprint,deskThumbprint])),
        proof=Buffer.from(await crypto.subtle.sign('Ed25519',office.privateKey,transcript)).toString('base64url');
    assert.ok(officeThumbprint&&deskThumbprint);
    subject.port.onmessage({data:{type:'pde.reconnect.proof',v:1,office:prior.office,desk:'echo',deskId:subject.desk.deskId,
        communication,nonceOffice,nonceDesk,proof},ports:[{}]});
    await new Promise(resolve=>setTimeout(resolve,20));
    assert.equal(subject.portClosed,true,'transferred ports after the initial request are protocol errors');
    assert.deepEqual(subject.sent.map(value=>value.type),['pde.reconnect.challenge']);
    assert.equal(subject.deliveries.length,0);subject.bridge.close();
});

test('offline reconnect refuses missing and durably revoked Desk records without silently reopening them',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),
        officeId='11111111-1111-4111-8111-111111111111',deskId='11111111-1111-4111-8111-222222222222',diagnostics=[];
    for(const history of [[],[{office:officeId,desk:'echo',generation:4,state:'removed'}]]){
        const subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,
            initialAttachmentHistory:history,logger:{forSource:()=>({info(_prefix,message){diagnostics.push(message);},error(){}})},
            approve:async()=>{assert.fail('offline reconnect cannot prompt for re-enrollment');}}),
            beforeConsumers=structuredClone(subject.consumers);
        subject.receive({...subject.event,ports:[subject.port],data:{type:'pde.reconnect',v:1,office:officeId,desk:'echo',deskId,
            communication:crypto.randomUUID(),nonceOffice:crypto.randomUUID(),publicJwk:office.publicJwk}});
        await new Promise(resolve=>setTimeout(resolve,20));
        assert.ok(diagnostics.some(item=>item.component==='desk.offline-reconnect'&&item.outcome==='refused'&&
            item.reason==='saved-attachment-mismatch'),'the Desk logs the fail-closed relationship reason without changing protocol or authority');
        assert.equal(subject.portClosed,true,'missing or revoked owner state must close the attempt');
        assert.equal(subject.deliveries.length,0);
        assert.equal(subject.events.length,0);
        assert.equal(subject.trustCalls.length,0);
        assert.deepEqual(subject.consumers,beforeConsumers);
        subject.bridge.close();
    }
});

test('offline reconnect refuses a Desk A-to-B-to-A revision change after proof and cannot replay the stale proof',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),
        prior={office:'11111111-1111-4111-8111-111111111111',desk:'echo',label:'Echo',origin:'https://office.test',officePublicJwk:office.publicJwk,relationshipRevision:7},
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,
            initialAttachmentHistory:[{office:prior.office,desk:'echo',generation:7,state:'active'}],
            approve:async()=>{assert.fail('offline reconnect cannot ask for approval');}}),
        communication=crypto.randomUUID(),nonceOffice=crypto.randomUUID();
    subject.receive({...subject.event,ports:[subject.port],data:{type:'pde.reconnect',v:1,office:prior.office,desk:'echo',deskId:subject.desk.deskId,
        communication,nonceOffice,publicJwk:office.publicJwk}});
    for(let i=0;i<100&&!subject.sent.some(value=>value.type==='pde.reconnect.challenge');i++)await new Promise(resolve=>setTimeout(resolve,2));
    const challenge=subject.sent.find(value=>value.type==='pde.reconnect.challenge');
    assert.ok(challenge,'the reconnect exchange must reach the fresh proof stage');
    const officeOrigin='https://office.test',deskOrigin='https://desk.test',officeThumbprint=await wire.thumbprint(office.publicJwk),
        deskThumbprint=await wire.thumbprint(deskIdentity.publicJwk),tuple={office:prior.office,desk:'echo',deskId:subject.desk.deskId,
            communication,nonceOffice,nonceDesk:challenge.nonceDesk},
        transcript=new TextEncoder().encode(JSON.stringify(['pde.office-desk.reconnect.v1','office',officeOrigin,deskOrigin,
            tuple.office,tuple.desk,tuple.deskId,tuple.communication,tuple.nonceOffice,tuple.nonceDesk,officeThumbprint,deskThumbprint])),
        proof=Buffer.from(await crypto.subtle.sign('Ed25519',office.privateKey,transcript)).toString('base64url');
    // Simulate removal and re-enrollment with the same IDs and key: the revision must remain non-reusable.
    subject.setAttachmentRevision(8);
    subject.setAttachmentRevision(9);
    const staleMessage={type:'pde.reconnect.proof',v:1,...tuple,proof};
    subject.port.onmessage({data:staleMessage});
    await new Promise(resolve=>setTimeout(resolve,20));
    assert.equal(subject.portClosed,true);
    assert.equal(subject.deliveries.length,0);
    assert.equal(subject.attachments[0].relationshipRevision,9,'the current A binding keeps its new non-reused revision');
    const deliveriesAfterStaleProof=subject.deliveries.length;
    subject.port.onmessage?.({data:staleMessage});
    await new Promise(resolve=>setTimeout(resolve,20));
    assert.equal(subject.deliveries.length,deliveriesAfterStaleProof,'replay after an ABA revision must not activate a channel');
    subject.bridge.close();
});

test('F7 refuses a repeated evidence frame while publisher verification is async',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),gateIdentity=await wire.createIdentity();
    let approvals=0;
    const subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,approve:async()=>{approvals++;return true;}});
    await approveF7Challenge(subject,office,gateIdentity,{duplicateEvidence:true});
    assert.equal(subject.sent.at(-1).type,'pde.attach.refused');assert.equal(approvals,0);assert.equal(subject.events.length,0);
    assert.equal(subject.trustCalls.length,0);assert.equal(subject.deliveries.length,0);subject.bridge.close();
});

test('F7 refuses a repeated Office proof while signature verification is async',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity();
    let releaseVerify=()=>{},verificationStarted=()=>{};
    const verifyBarrier=new Promise(resolve=>{releaseVerify=resolve;});
    const verifyStarted=new Promise(resolve=>{verificationStarted=resolve;});
    const cryptoObject={...globalThis.crypto,subtle:{...globalThis.crypto.subtle,
        async verify(...args){verificationStarted();await verifyBarrier;return globalThis.crypto.subtle.verify(...args);}}};
    const subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,cryptoObject});
    await approveChallenge(subject,office,value=>value,async()=>{},async(current,proof)=>{
        await verifyStarted;
        current.port.onmessage({data:proof});
        releaseVerify();
    });
    assert.equal(subject.sent.at(-1).type,'pde.attach.refused');
    assert.equal(subject.events.length,0);assert.equal(subject.deliveries.length,0);subject.bridge.close();
});

test('F7 refuses a repeated Office proof while Person approval is pending',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity();
    let releaseApproval=()=>{},approvalStarted=()=>{};
    const approvalBarrier=new Promise(resolve=>{releaseApproval=resolve;});
    const approvalReady=new Promise(resolve=>{approvalStarted=resolve;});
    const subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,approve:async()=>{
        approvalStarted();await approvalBarrier;return true;
    }});
    await approveChallenge(subject,office,value=>value,async()=>{},async(current,proof)=>{
        await approvalReady;
        current.port.onmessage({data:proof});
        releaseApproval();
    });
    assert.equal(subject.sent.at(-1).type,'pde.attach.refused');
    assert.equal(subject.events.length,0);assert.equal(subject.deliveries.length,0);subject.bridge.close();
});

test('a known revoked Office relationship requires explicit Desk approval and confirmed re-enrollment',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity();
    let approval,personApprovals=0;
    const subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,approve:async()=>{personApprovals++;return true;}});
    subject.attachmentHistory.push({office:subject.event.data.office,desk:'echo',generation:1,state:'removed'});
    subject.desk.attach=async input=>{approval=input;subject.events.push(input);subject.attachments.push({...input,relationshipRevision:2});return 2;};
    await approveChallenge(subject,office);
    assert.equal(personApprovals,1);assert.equal(approval.confirmed,true);assert.equal(subject.sent.at(-1).type,'pde.attached');
    subject.bridge.close();
});

test('F7 refuses a deliberate Add when Gate trust changes before the serialized commit',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),gate=await wire.createIdentity(),gateId=await wire.thumbprint(gate.publicJwk),
        prior={office:'11111111-1111-4111-8111-111111111111',desk:'echo',label:'Echo',officePublicJwk:office.publicJwk,relationshipRevision:1};
    let subject;const logs=[];
    subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,
        initialGateHistory:[{gate:gateId,origin:'https://office.test',generation:1,state:'removed'}],
        logger:{forSource(){return {error(message,data){logs.push({message,data});}}; }},
        trustGateHook:async()=>{subject.gateHistory.push({gate:gateId,origin:'https://office.test',generation:2,state:'active'});}});
    await approveF7Challenge(subject,office,gate);
    assert.equal(subject.sent.at(-1).type,'pde.attach.refused',JSON.stringify(logs));
    assert.equal(subject.trustCalls.length,1,'a deliberate Add attempts Gate trust after proof');
    assert.equal(subject.gates.length,0,'stale Gate state must not commit trust');
    assert.equal(subject.deliveries.length,0,'a stale approval must not activate a Desk channel');
    subject.bridge.close();
});

test('Runtime shutdown sends the exact attached channel tuple before closing its port',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,clientId:'closing-client'});
    await approveChallenge(subject,office);
    const {office:officeId,desk,deskId,communication}=subject.event.data;
    subject.bridge.close();
    assert.deepEqual(subject.sent.at(-1),{type:'pde.channel.closed',office:officeId,desk,deskId,communication});
});

test('an active attachment accepts sustained distinct messages beyond 1024',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),subject=setup({identity:deskIdentity,
        officePublicJwk:office.publicJwk});
    await approveChallenge(subject,office);
    const gate=await wire.createIdentity(),content=await wire.sign(wire.message('discovery.request',
        {gate:gate.id,account:crypto.randomUUID(),office:subject.event.data.office,consumer:crypto.randomUUID(),desk:'echo'},
        {deskId:subject.desk.deskId}),gate);
    for (let index=0;index<1030;index++) await subject.port.onmessage({data:{id:`message-${index}`,content}});
    await subject.port.onmessage({data:{id:'message-0',content}});
    assert.equal(subject.received.length,1031,'a transport ID is not rejected only because it appeared earlier on this binding');
    assert.equal(subject.sent.filter(value=>value.content==='signed-result').length,1031,
        'valid signed Wire messages beyond the former cutoff are dispatched and correlated');
    subject.bridge.close();
});

test('Desk arms one Office launch and sends its identity only over the exact-origin transferred port',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),
        subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,clientId:'origin-client'});
    await approveChallenge(subject,office);
    const randomToken=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
        .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,''),launch=randomToken(),nonce=randomToken(),
        account='99999999-9999-4999-8999-999999999999';
    subject.port.onmessage({data:{type:'pde.desk.admin.launch',v:1,launch,expiresAt:Date.now()+60000,account}});
    assert.deepEqual(subject.sent.at(-1),{type:'pde.desk.admin.armed',v:1,launch});
    const viewMessages=[],viewPort={postMessage(value){viewMessages.push(value);},start(){},close(){this.closed=true;}};
    subject.receive({source:{},origin:'https://attacker.test',runtimeClientId:'origin-client',ports:[viewPort],data:{type:'pde.desk.view.hello',v:1,launch,nonce}});
    assert.equal(viewMessages.length,0);
    const wrongClientPort={...viewPort,closed:false};
    subject.receive({source:{},origin:'https://desk.test',runtimeClientId:'other-client',ports:[wrongClientPort],data:{type:'pde.desk.view.hello',v:1,launch,nonce}});
    assert.equal(wrongClientPort.closed,true,'a sibling Desk runtime client cannot claim the Office-bound launch');
    subject.receive({source:{},origin:'https://desk.test',runtimeClientId:'origin-client',ports:[viewPort],data:{type:'pde.desk.view.hello',v:1,launch,nonce}});
    for (let i=0;i<100 && !viewMessages.length;i++) await new Promise(resolve=>setTimeout(resolve,2));
    assert.equal(viewMessages[0]?.type,'pde.desk.view.ready');
    const ready=viewMessages[0],key=await crypto.subtle.importKey('jwk',ready.publicJwk,'Ed25519',false,['verify']);
    assert.equal(await crypto.subtle.verify('Ed25519',key,Uint8Array.from(atob(ready.proof.replaceAll('-','+').replaceAll('_','/').padEnd(88,'=')),c=>c.charCodeAt(0)),
        new TextEncoder().encode(JSON.stringify(['pde.desk.view.v1',launch,nonce,ready.deskId,'OKP','Ed25519',ready.publicJwk.x]))),true);
    assert.equal(subject.sent.at(-1).type,'pde.desk.admin.ready','an authenticated same-origin sibling view can use the live owner launch');
    subject.bridge.close();
});

test('Desk binds standalone publisher proof to the authenticated Office origin',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk});
    await approveChallenge(subject,office);
    const randomToken=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
        .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,''),launch=randomToken(),account='99999999-9999-4999-8999-999999999999';
    subject.port.onmessage({data:{type:'pde.desk.admin.launch',v:1,launch,expiresAt:Date.now()+60000,account}});
    const messages=[],viewPort={postMessage(value){messages.push(value);},start(){},close(){}};
    subject.receive({source:{},origin:'https://desk.test',ports:[viewPort],data:{type:'pde.desk.view.hello',v:1,launch,nonce:randomToken()}});
    for (let i=0;i<100&&!messages.some(item=>item.type==='pde.desk.view.ready');i++) await new Promise(resolve=>setTimeout(resolve,2));
    const request=randomToken();
    viewPort.onmessage({data:{type:'pde.desk.trust.begin',v:1,request}});
    const requested=subject.sent.at(-1);
    assert.equal(requested.type,'pde.desk.admin.evidence.request');
    const gate=await wire.createIdentity(),officeOrigin=subject.event.origin,foreignOrigin='https://gate.test',nonce=randomToken(),issuedAt=Date.now(),expiresAt=issuedAt+30000,
        attempt=requested.attempt,officeId=subject.event.data.office,deskId=subject.desk.deskId,
        identity={id:gate.id,publicJwk:{kty:'OKP',crv:'Ed25519',x:gate.publicJwk.x}},
        proof={purpose:'desk-trust-v1',challengeId:crypto.randomUUID(),origin:officeOrigin,gate:gate.id,account,officeId,deskId,attempt,nonce,
            issuedAt,expiresAt,publicJwk:identity.publicJwk};
    proof.signature=Buffer.from(await crypto.subtle.sign('Ed25519',gate.privateKey,new TextEncoder().encode(JSON.stringify([
        'pde.gate.desk-trust.v1',proof.challengeId,officeOrigin,gate.id,account,officeId,deskId,attempt,nonce,issuedAt,expiresAt])))).toString('base64url');
    const evidence={type:'pde.desk.admin.evidence',v:1,request,identity,proof};
    assert.deepEqual(Object.keys(evidence).sort(),['identity','proof','request','type','v']);
    subject.port.onmessage({data:evidence});
    for (let i=0;i<100&&!messages.some(item=>item.type==='pde.desk.trust.candidate');i++) await new Promise(resolve=>setTimeout(resolve,2));
    assert.equal(messages.at(-1).gateOrigin,officeOrigin,'candidate origin is pinned from the authenticated Office parent');
    assert.deepEqual(messages.at(-1).publicJwk,identity.publicJwk);
    viewPort.onmessage({data:{type:'pde.desk.trust.approve',v:1,request,gateId:gate.id,fingerprint:gate.id}});
    viewPort.onmessage({data:{type:'pde.desk.trust.approve',v:1,request,gateId:gate.id,fingerprint:gate.id}});
    for (let i=0;i<100&&!messages.some(item=>item.request===request&&item.status==='trusted');i++) await new Promise(resolve=>setTimeout(resolve,2));
    assert.equal(subject.trustCalls[0].options.origin,officeOrigin);
    assert.equal(subject.trustCalls[0].options.expectedAttachment.office,officeId);
    assert.equal(subject.trustCalls[0].options.expectedAttachment.desk,'echo');
    assert.equal(subject.trustCalls.length,1,'replayed approve must not write the trust twice');
    assert.equal(messages.at(-1).status,'trusted');
    const secondRequest=randomToken();
    viewPort.onmessage({data:{type:'pde.desk.trust.begin',v:1,request:secondRequest}});
    const secondAttempt=subject.sent.at(-1).attempt,secondNonce=randomToken(),secondIssued=Date.now(),secondExpires=secondIssued+30000,
        secondProof={purpose:'desk-trust-v1',challengeId:crypto.randomUUID(),origin:foreignOrigin,gate:gate.id,account,officeId,deskId,
            attempt:secondAttempt,nonce:secondNonce,issuedAt:secondIssued,expiresAt:secondExpires,publicJwk:identity.publicJwk};
    secondProof.signature=Buffer.from(await crypto.subtle.sign('Ed25519',gate.privateKey,new TextEncoder().encode(JSON.stringify([
        'pde.gate.desk-trust.v1',secondProof.challengeId,foreignOrigin,gate.id,account,officeId,deskId,secondAttempt,secondNonce,
        secondIssued,secondExpires])))).toString('base64url');
    subject.port.onmessage({data:{type:'pde.desk.admin.evidence',v:1,request:secondRequest,identity,proof:secondProof}});
    for (let i=0;i<100&&!messages.some(item=>item.request===secondRequest && item.type==='pde.desk.trust.error');i++)
        await new Promise(resolve=>setTimeout(resolve,2));
    assert.deepEqual(messages.filter(item=>item.request===secondRequest).map(item=>item.type),
        ['pde.desk.trust.error']);
    assert.equal(messages.at(-1).code,'invalid_evidence','a foreign signed origin fails despite the relayed Office field');
    assert.equal(subject.trustCalls.length,1);

    const thirdRequest=randomToken();
    viewPort.onmessage({data:{type:'pde.desk.trust.begin',v:1,request:thirdRequest}});
    const thirdAttempt=subject.sent.at(-1).attempt,thirdIssued=Date.now(),thirdExpires=thirdIssued+30000,
        extraProof={purpose:'desk-trust-v1',challengeId:crypto.randomUUID(),origin:officeOrigin,gate:gate.id,account,officeId,deskId,
            attempt:thirdAttempt,nonce:randomToken(),issuedAt:thirdIssued,expiresAt:thirdExpires,publicJwk:identity.publicJwk};
    extraProof.signature=Buffer.from(await crypto.subtle.sign('Ed25519',gate.privateKey,new TextEncoder().encode(JSON.stringify([
        'pde.gate.desk-trust.v1',extraProof.challengeId,officeOrigin,gate.id,account,officeId,deskId,thirdAttempt,extraProof.nonce,
        thirdIssued,thirdExpires])))).toString('base64url');
    subject.port.onmessage({data:{type:'pde.desk.admin.evidence',v:1,request:thirdRequest,identity,proof:extraProof,gateOrigin:officeOrigin}});
    assert.deepEqual(messages.filter(item=>item.request===thirdRequest).map(item=>item.type),['pde.desk.trust.error']);
    assert.equal(messages.at(-1).code,'invalid_evidence','the retired extra gateOrigin field fails fast');
    assert.equal(subject.trustCalls.length,1);
    subject.bridge.close();
});

test('standalone Gate approval fails closed when the Desk binding closes during persistence',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity();
    /** @type {(value:any)=>void} */ let trustStarted;
    /** @type {(value?:unknown)=>void} */ let releaseTrust;
    const started=new Promise(resolve=>{trustStarted=resolve;}),blocked=new Promise(resolve=>{releaseTrust=resolve;});
    const subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,trustGateHook:async({options})=>{
        trustStarted(options);await blocked;
    }});
    await approveChallenge(subject,office);
    const randomToken=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
        .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,''),launch=randomToken(),account='99999999-9999-4999-8999-999999999999';
    subject.port.onmessage({data:{type:'pde.desk.admin.launch',v:1,launch,expiresAt:Date.now()+60000,account}});
    const messages=[],viewPort={postMessage(value){messages.push(value);},start(){},close(){}};
    subject.receive({source:{},origin:'https://desk.test',ports:[viewPort],data:{type:'pde.desk.view.hello',v:1,launch,nonce:randomToken()}});
    for (let i=0;i<100&&!messages.some(value=>value.type==='pde.desk.view.ready');i++) await new Promise(resolve=>setTimeout(resolve,2));
    const request=randomToken();viewPort.onmessage({data:{type:'pde.desk.trust.begin',v:1,request}});
    const requested=subject.sent.at(-1),gate=await wire.createIdentity(),officeOrigin=subject.event.origin,nonce=randomToken(),issuedAt=Date.now(),expiresAt=issuedAt+30000,
        attempt=requested.attempt,officeId=subject.event.data.office,deskId=subject.desk.deskId,
        identity={id:gate.id,publicJwk:{kty:'OKP',crv:'Ed25519',x:gate.publicJwk.x}},
        proof={purpose:'desk-trust-v1',challengeId:crypto.randomUUID(),origin:officeOrigin,gate:gate.id,account,officeId,deskId,attempt,nonce,
            issuedAt,expiresAt,publicJwk:identity.publicJwk};
    proof.signature=Buffer.from(await crypto.subtle.sign('Ed25519',gate.privateKey,new TextEncoder().encode(JSON.stringify([
        'pde.gate.desk-trust.v1',proof.challengeId,officeOrigin,gate.id,account,officeId,deskId,attempt,nonce,issuedAt,expiresAt])))).toString('base64url');
    subject.port.onmessage({data:{type:'pde.desk.admin.evidence',v:1,request,identity,proof}});
    for (let i=0;i<100&&!messages.some(value=>value.type==='pde.desk.trust.candidate');i++) await new Promise(resolve=>setTimeout(resolve,2));
    viewPort.onmessage({data:{type:'pde.desk.trust.approve',v:1,request,gateId:gate.id,fingerprint:gate.id}});
    const options=await started;
    assert.equal(typeof options.validateCurrent,'function');
    subject.bridge.close();
    releaseTrust();
    for (let i=0;i<100&&!messages.some(value=>value.type==='pde.desk.trust.error');i++) await new Promise(resolve=>setTimeout(resolve,2));
    assert.equal(options.validateCurrent(),false);
    assert.equal(subject.gates.length,0,'closed Desk binding must not commit standalone Gate trust');
    assert.notEqual(messages.at(-1)?.status,'trusted');
});

test('Bundled Add Desk authenticates F7 v2 and commits Desk attachment and Gate trust without a second approval',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),gate=await wire.createIdentity(),
        deskId=crypto.randomUUID(),officeId=crypto.randomUUID(),account=crypto.randomUUID(),route='echo',officeOrigin='https://office.test',origin=officeOrigin,
        communication=crypto.randomUUID(),nonceOffice=crypto.randomUUID(),nonceDesk=crypto.randomUUID(),
        gateId=await wire.thumbprint(gate.publicJwk),officeKeyThumbprint=await wire.thumbprint(office.publicJwk),
        deskKeyThumbprint=await wire.thumbprint(deskIdentity.publicJwk),attachments=[],gates=[],gateOrigins=[],sent=[],
        commits={attachment:0,gate:0};let approvalCalls=0;
    const desk={deskId,snapshot:()=>({attachments,gates,gateOrigins,attachmentRevision:commits.attachment}),
        async attach(input){commits.attachment++;attachments.push({...input,relationshipRevision:commits.attachment});return commits.attachment;},
        async activateCommunication(delivery,{expectedRelationshipRevision,validateCurrent,publish}){
            const current=attachments.find(item=>item.office===delivery.office);
            if(!current||current.relationshipRevision!==expectedRelationshipRevision||validateCurrent?.()!==true)
                throw Error('saved Desk attachment changed');
            publish();
        },
        async bindOfficeKey(){assert.fail('A new Office relationship commits its pin with the attachment');},
        async trustGate(publicJwk,options){commits.gate++;const fingerprint=await wire.thumbprint(publicJwk);gates.push({gate:fingerprint,publicJwk});
            gateOrigins.push({origin:options.origin,gate:fingerprint});return fingerprint;},
        openCommunication(){},closeCommunication(){},async receive(){return undefined;}};
    let listener;
    const parent={},windowObject={parent,location:{origin:'https://desk.test'},addEventListener(name,fn){if(name==='message')listener=fn;},removeEventListener(){}};
    const bridge=installOfficeBridge({desk,identity:deskIdentity,wire,windowObject,trustedOfficeOrigins:[officeOrigin],
        approveAttachment:async()=>{approvalCalls++;return true;}});
    const port={postMessage(value){sent.push(value);},start(){},close(){}};
    const initial={type:'pde.attach',v:2,office:officeId,desk:route,deskId,label:'Echo',communication,nonceOffice,
        publicJwk:office.publicJwk,gate:gateId,account};
    const receive=value=>{port.onmessage?.({data:value});};
    const waitFor=async predicate=>{for(let i=0;i<100;i++){const value=predicate();if(value)return value;await new Promise(resolve=>setTimeout(resolve,2));}
        assert.fail('F7 v2 exchange did not reach the expected message');};
    try {
        listener({source:parent,origin:officeOrigin,ports:[port],data:initial});
        const pending=await waitFor(()=>sent.find(value=>value.type==='pde.attach.pending'));
        assert.equal(pending.v,2);assert.deepEqual(Object.keys(pending).sort(),
            ['attempt','communication','desk','deskId','nonceDesk','nonceOffice','office','type','v'].sort());
        assert.match(pending.nonceDesk,/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
        const issuedAt=Date.now(),expiresAt=issuedAt+30000,attempt=pending.attempt,challengeId=crypto.randomUUID(),nonce=randomBytes(32).toString('base64url'),
            gatePublicJwk={kty:'OKP',crv:'Ed25519',x:gate.publicJwk.x},publisherProof={purpose:'desk-trust-v1',challengeId,origin,gate:gateId,
                account,officeId,deskId,attempt,nonce,issuedAt,expiresAt,publicJwk:gatePublicJwk};
        publisherProof.signature=Buffer.from(await crypto.subtle.sign('Ed25519',gate.privateKey,new TextEncoder().encode(JSON.stringify([
            'pde.gate.desk-trust.v1',challengeId,origin,gateId,account,officeId,deskId,attempt,nonce,issuedAt,expiresAt])))).toString('base64url');
        const identity={id:gateId,publicJwk:gatePublicJwk};
        receive({...pending,type:'pde.attach.evidence',identity,proof:publisherProof});
        const tuple={office:officeId,desk:route,deskId,communication,nonceOffice:pending.nonceOffice,nonceDesk:pending.nonceDesk,attempt};
        const transcript=(role)=>new TextEncoder().encode(JSON.stringify(['pde.office-desk.attach.v2',role,gateId,account,officeId,route,deskId,
            communication,pending.nonceOffice,pending.nonceDesk,attempt,challengeId,nonce,officeKeyThumbprint,deskKeyThumbprint]));
        const challenge=await waitFor(()=>sent.find(value=>value.type==='pde.attach.challenge'&&value.v===2));
        assert.deepEqual(Object.fromEntries(Object.entries(challenge).filter(([key])=>key!=='proof')),
            {...tuple,type:'pde.attach.challenge',v:2,publisherChallengeId:challengeId,publicJwk:deskIdentity.publicJwk});
        assert.equal(await crypto.subtle.verify('Ed25519',await crypto.subtle.importKey('jwk',deskIdentity.publicJwk,'Ed25519',false,['verify']),
            Buffer.from(challenge.proof,'base64url'),transcript('desk')),true);
        const officeProof=Buffer.from(await crypto.subtle.sign('Ed25519',office.privateKey,transcript('office'))).toString('base64url');
        receive({...tuple,type:'pde.attach.proof',v:2,publisherChallengeId:challengeId,publicJwk:office.publicJwk,proof:officeProof});
        const confirmation=await waitFor(()=>sent.find(value=>value.type==='pde.attached'&&value.v===2));
        assert.equal(confirmation.publisherChallengeId,challengeId);
        assert.equal(confirmation.attachment,'committed');assert.equal(confirmation.gateTrust,'committed');
        assert.equal(commits.attachment,1);assert.equal(commits.gate,1);assert.equal(approvalCalls,0);
        assert.equal(attachments[0].office,officeId);assert.equal(attachments[0].officePublicJwk.x,office.publicJwk.x);
        assert.deepEqual(gateOrigins,[{origin,gate:gateId}]);
    } finally {bridge.close();}
});

test('deliberate Add re-establishes removed Desk and Gate history without another approval',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),gate=await wire.createIdentity(),
        officeId='11111111-1111-4111-8111-111111111111',deskId='11111111-1111-4111-8111-222222222222',gateId=await wire.thumbprint(gate.publicJwk),
        logs=[],subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,
            initialAttachmentHistory:[{office:officeId,desk:'echo',generation:3,state:'removed'}],
            initialGateHistory:[{gate:gateId,origin:'https://office.test',generation:2,state:'removed'}],
            logger:{forSource(){return {error(message,data){logs.push({message,data});}};}},
            approve:async()=>{assert.fail('deliberate Add already supplies re-establishment intent');}});
    await approveF7Challenge(subject,office,gate);
    assert.equal(subject.sent.at(-1).type,'pde.attached',JSON.stringify({logs,events:subject.events,trustCalls:subject.trustCalls,
        attachments:subject.attachments,gates:subject.gates,gateOrigins:subject.gateOrigins}));
    assert.equal(subject.events[0].confirmed,true,'removed Desk attachment is deliberately re-established');
    assert.equal(subject.trustCalls.length,1);
    assert.equal(subject.trustCalls[0].options.confirmed,true,'removed Gate trust is deliberately re-established');
    assert.equal(subject.deliveries.length,1);
    subject.bridge.close();
});

test('F7 v2 rejects invalid publisher evidence before either Desk-owned commit',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),subject=setup({identity:deskIdentity,
        officePublicJwk:office.publicJwk}),account=crypto.randomUUID(),gate=await wire.createIdentity();
    subject.event.data={...subject.event.data,v:2,gate:await wire.thumbprint(gate.publicJwk),account};
    try {
        subject.receive(subject.event);
        for(let i=0;i<100&&!subject.sent.some(item=>item.type==='pde.attach.pending');i++)await new Promise(resolve=>setTimeout(resolve,2));
        const pending=subject.sent.find(item=>item.type==='pde.attach.pending');assert.ok(pending);
        subject.port.onmessage({data:{...pending,type:'pde.attach.evidence',identity:{id:'substituted',publicJwk:gate.publicJwk},proof:{}}});
        for(let i=0;i<100&&!subject.sent.some(item=>item.type==='pde.attach.refused');i++)await new Promise(resolve=>setTimeout(resolve,2));
        assert.ok(subject.sent.some(item=>item.type==='pde.attach.refused'));
        assert.equal(subject.events.length,0);assert.equal(subject.trustCalls.length,0);assert.equal(subject.deliveries.length,0);
    } finally {subject.bridge.close();}
});

test('F7 v2 rejects a valid signed publisher proof for a different origin than its Office parent',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),subject=setup({identity:deskIdentity,
        officePublicJwk:office.publicJwk}),account=crypto.randomUUID(),gate=await wire.createIdentity(),officeId=crypto.randomUUID(),deskId='11111111-1111-4111-8111-222222222222',
        route='echo',publisherOrigin='https://other-gate.test',attemptNonce=()=>randomBytes(32).toString('base64url');
    subject.event.data={...subject.event.data,v:2,office:officeId,deskId,gate:await wire.thumbprint(gate.publicJwk),account};
    try {
        subject.receive(subject.event);
        for(let i=0;i<100&&!subject.sent.some(item=>item.type==='pde.attach.pending');i++)await new Promise(resolve=>setTimeout(resolve,2));
        const pending=subject.sent.find(item=>item.type==='pde.attach.pending');assert.ok(pending);
        const issuedAt=Date.now(),expiresAt=issuedAt+30000,challengeId=crypto.randomUUID(),nonce=attemptNonce(),
            publicJwk={kty:'OKP',crv:'Ed25519',x:gate.publicJwk.x},proof={purpose:'desk-trust-v1',challengeId,origin:publisherOrigin,
                gate:subject.event.data.gate,account,officeId,deskId,attempt:pending.attempt,nonce,issuedAt,expiresAt,publicJwk};
        proof.signature=Buffer.from(await crypto.subtle.sign('Ed25519',gate.privateKey,new TextEncoder().encode(JSON.stringify([
            'pde.gate.desk-trust.v1',challengeId,publisherOrigin,proof.gate,account,officeId,deskId,pending.attempt,nonce,issuedAt,expiresAt])))).toString('base64url');
        subject.port.onmessage({data:{...pending,type:'pde.attach.evidence',identity:{id:proof.gate,publicJwk},proof}});
        for(let i=0;i<100&&!subject.sent.some(item=>item.type==='pde.attach.refused');i++)await new Promise(resolve=>setTimeout(resolve,2));
        assert.ok(subject.sent.some(item=>item.type==='pde.attach.refused'));
        assert.equal(subject.events.length,0);assert.equal(subject.trustCalls.length,0);assert.equal(subject.deliveries.length,0);
    } finally {subject.bridge.close();}
});

test('F7 v2 refuses an expired publisher proof before committing Desk authority',async()=>{
    const office=await wire.createIdentity(),deskIdentity=await wire.createIdentity(),gate=await wire.createIdentity();let thumbprints=0;
    const delayedWire={...wire,async thumbprint(publicJwk){const result=await wire.thumbprint(publicJwk);
        if(++thumbprints===3)await new Promise(resolve=>setTimeout(resolve,120));return result;}};
    const subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,wireService:delayedWire}),
        account=crypto.randomUUID(),officeId=subject.event.data.office,deskId=subject.event.data.deskId,route='echo';
    subject.event.data={...subject.event.data,v:2,gate:await wire.thumbprint(gate.publicJwk),account};
    try {
        subject.receive(subject.event);
        for(let i=0;i<100&&!subject.sent.some(item=>item.type==='pde.attach.pending');i++)await new Promise(resolve=>setTimeout(resolve,2));
        const pending=subject.sent.find(item=>item.type==='pde.attach.pending');assert.ok(pending);
        const issuedAt=Date.now(),expiresAt=issuedAt+80,challengeId=crypto.randomUUID(),nonce=randomBytes(32).toString('base64url'),
            publicJwk={kty:'OKP',crv:'Ed25519',x:gate.publicJwk.x},proof={purpose:'desk-trust-v1',challengeId,origin:'https://office.test',
                gate:subject.event.data.gate,account,officeId,deskId,attempt:pending.attempt,nonce,issuedAt,expiresAt,publicJwk};
        proof.signature=Buffer.from(await crypto.subtle.sign('Ed25519',gate.privateKey,new TextEncoder().encode(JSON.stringify([
            'pde.gate.desk-trust.v1',challengeId,proof.origin,proof.gate,account,officeId,deskId,pending.attempt,nonce,issuedAt,expiresAt])))).toString('base64url');
        subject.port.onmessage({data:{...pending,type:'pde.attach.evidence',identity:{id:proof.gate,publicJwk},proof}});
        for(let i=0;i<100&&!subject.sent.some(item=>item.type==='pde.attach.challenge');i++)await new Promise(resolve=>setTimeout(resolve,2));
        const challenge=subject.sent.find(item=>item.type==='pde.attach.challenge');assert.ok(challenge);
        const common={gate:proof.gate,account,office:officeId,desk:route,deskId,communication:pending.communication,
            nonceOffice:pending.nonceOffice,nonceDesk:pending.nonceDesk,attempt:pending.attempt,publisherChallengeId:challengeId,
            publisherNonce:nonce,officeKeyThumbprint:await wire.thumbprint(office.publicJwk),deskKeyThumbprint:await wire.thumbprint(deskIdentity.publicJwk)};
        const officeProof=Buffer.from(await crypto.subtle.sign('Ed25519',office.privateKey,
            new TextEncoder().encode(JSON.stringify(['pde.office-desk.attach.v2','office',common.gate,common.account,common.office,
                common.desk,common.deskId,common.communication,common.nonceOffice,common.nonceDesk,common.attempt,
                common.publisherChallengeId,common.publisherNonce,common.officeKeyThumbprint,common.deskKeyThumbprint])))).toString('base64url');
        subject.port.onmessage({data:{...pending,type:'pde.attach.proof',v:2,publisherChallengeId:challengeId,
            publicJwk:office.publicJwk,proof:officeProof}});
        for(let i=0;i<100&&!subject.sent.some(item=>item.type==='pde.attach.refused');i++)await new Promise(resolve=>setTimeout(resolve,2));
        assert.ok(subject.sent.some(item=>item.type==='pde.attach.refused'));
        assert.equal(subject.events.length,0);assert.equal(subject.trustCalls.length,0);assert.equal(subject.deliveries.length,0);
    } finally {subject.bridge.close();}
});

test('wrong or replayed Office proof and a changed pinned key grant no channel authority',async()=>{
    const office=await wire.createIdentity(), wrong=await wire.createIdentity(), deskIdentity=await wire.createIdentity();
    const invalid=setup({identity:deskIdentity,officePublicJwk:office.publicJwk});
    await approveChallenge(invalid,wrong);
    assert.equal(invalid.events.length,0); assert.equal(invalid.deliveries.length,0);
    assert.equal(invalid.sent.at(-1).type,'pde.attach.refused'); invalid.bridge.close();

    const saved={office:'11111111-1111-4111-8111-111111111111',desk:'echo',label:'Echo',
        officePublicJwk:office.publicJwk,relationshipRevision:1};
    const invalidReconnect=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior:saved,
        approve:async()=>{throw Error('saved attachment must not request Person approval');}});
    await approveChallenge(invalidReconnect,wrong);
    assert.equal(invalidReconnect.events.length,0); assert.equal(invalidReconnect.deliveries.length,0);
    assert.equal(invalidReconnect.sent.at(-1).type,'pde.attach.refused'); invalidReconnect.bridge.close();

    const stale=setup({identity:deskIdentity,officePublicJwk:office.publicJwk});
    await approveChallenge(stale,office,value=>({...value,nonceOffice:crypto.randomUUID()}));
    assert.equal(stale.events.length,0); assert.equal(stale.deliveries.length,0);
    assert.equal(stale.sent.at(-1).type,'pde.attach.refused'); stale.bridge.close();

    const wrongOffice=setup({identity:deskIdentity,officePublicJwk:office.publicJwk});
    await approveChallenge(wrongOffice,office,value=>({...value,office:crypto.randomUUID()}));
    assert.equal(wrongOffice.events.length,0); assert.equal(wrongOffice.deliveries.length,0);
    assert.equal(wrongOffice.sent.at(-1).type,'pde.attach.refused'); wrongOffice.bridge.close();

    const wrongContext=setup({identity:deskIdentity,officePublicJwk:office.publicJwk});
    await approveChallenge(wrongContext,office,value=>({...value,communication:'another-channel'}));
    assert.equal(wrongContext.events.length,0); assert.equal(wrongContext.deliveries.length,0);
    assert.equal(wrongContext.sent.at(-1).type,'pde.attach.refused'); wrongContext.bridge.close();

    const declined=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,approve:async()=>false});
    await approveChallenge(declined,office);
    assert.equal(declined.sent.at(-1).type,'pde.attach.refused'); assert.equal(declined.events.length,0);
    declined.bridge.close();

    const prior={office:'11111111-1111-4111-8111-111111111111',desk:'echo',label:'Echo',officePublicJwk:wrong.publicJwk,relationshipRevision:1};
    const substituted=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior,approve:async()=>{throw Error('must not prompt');}});
    await approveChallenge(substituted,office);
    assert.equal(substituted.sent.at(-1).type,'pde.attach.refused'); assert.equal(substituted.events.length,0);
    substituted.bridge.close();

    const removed={office:'11111111-1111-4111-8111-111111111111',desk:'echo',label:'Echo',
        officePublicJwk:office.publicJwk,relationshipRevision:1};
    const revoked=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior:removed,
        approve:async()=>{throw Error('saved attachment must not request Person approval');}});
    await approveChallenge(revoked,office,value=>value,async()=>{revoked.attachments.splice(0,1);});
    assert.equal(revoked.deliveries.length,0); assert.equal(revoked.sent.at(-1).type,'pde.attach.refused');
    revoked.bridge.close();

    const legacy={office:'11111111-1111-4111-8111-111111111111',desk:'echo',label:'Echo',relationshipRevision:1};
    let legacyApproval;
    const reapproved=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior:legacy,
        approve:async value=>(legacyApproval=value,true)});
    await approveChallenge(reapproved,office);
    assert.equal(legacyApproval.existing.office,legacy.office);
    assert.equal(legacyApproval.existing.officePublicJwk,undefined);
    assert.equal(legacyApproval.continuity,'first-authenticated-key');
    assert.equal(reapproved.events[0].bindOfficeKey,'11111111-1111-4111-8111-111111111111');
    assert.equal(reapproved.events[0].publicJwk.x,office.publicJwk.x);
    assert.equal(reapproved.deliveries.length,1); reapproved.bridge.close();
});
