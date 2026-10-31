import test from 'node:test';
import assert from 'node:assert/strict';
import {createWire} from '@flancer32/pde-wire';
import {installOfficeBridge} from '../../web/attachment.mjs';

const wire = createWire({crypto:globalThis.crypto});
const transcript = (value, role) => new TextEncoder().encode(JSON.stringify(['pde.office-desk.attach.v1', role, value.office,
    value.desk, value.deskId, value.communication, value.nonceOffice, value.nonceDesk]));

function setup({identity, officePublicJwk, approve = async () => true, prior = null}) {
    let listener;
    const parent = {}, events = [], deliveries = [], sent = [];
    const officeId='11111111-1111-4111-8111-111111111111';
    const attachments = prior ? [prior] : [];
    const windowObject = {parent, addEventListener(_, fn) {listener=fn;}, removeEventListener(){}};
    const desk = {deskId:'11111111-1111-4111-8111-222222222222', snapshot:()=>({attachments}),
        async attach(input) {events.push(input); attachments.push(input);},
        async bindOfficeKey(office, publicJwk) {events.push({bindOfficeKey:office,publicJwk}); attachments[0].officePublicJwk=publicJwk; return attachments[0].relationshipRevision ?? 0;},
        openCommunication(d) {deliveries.push(d);}, closeCommunication(){},
        async receive(compact) {if(compact==='bad') throw Error('invalid'); return 'signed-result';}};
    const bridge=installOfficeBridge({desk,identity,windowObject,trustedOfficeOrigins:['https://office.test'],approveAttachment:approve});
    const port={postMessage(m){sent.push(m);},start(){},close(){}};
    const event={source:parent,origin:'https://office.test',ports:[port],data:{type:'pde.attach',office:officeId,desk:'echo',deskId:'11111111-1111-4111-8111-222222222222',
        label:'Echo',communication:crypto.randomUUID(),nonceOffice:crypto.randomUUID(),publicJwk:officePublicJwk}};
    return {bridge,desk,identity,events,deliveries,sent,port,event,receive(value){listener(value);}};
}

async function approveChallenge(subject, officeIdentity, edit = value => value) {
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
    subject.port.onmessage({data:edit(proof)});
    for (let i=0; i<100 && !subject.sent.some(item=>item.type==='pde.attached'||item.type==='pde.attach.refused'); i++)
        await new Promise(resolve=>setTimeout(resolve,5));
}

test('Person-approved, mutually authenticated attachment binds Office key before opening Desk channel',async()=>{
    const office=await wire.createIdentity(), deskIdentity=await wire.createIdentity();
    let approved;
    const subject=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,approve:async value=>(approved=value,true)});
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
    assert.equal(subject.sent.at(-1).error,'Desk request rejected');
    await subject.port.onmessage({data:{id:'two',content:'signed-request'}});
    assert.equal(subject.sent.at(-1).content,'signed-result'); bridge.close();
});

test('wrong or replayed Office proof and a changed pinned key grant no channel authority',async()=>{
    const office=await wire.createIdentity(), wrong=await wire.createIdentity(), deskIdentity=await wire.createIdentity();
    const invalid=setup({identity:deskIdentity,officePublicJwk:office.publicJwk});
    await approveChallenge(invalid,wrong);
    assert.equal(invalid.events.length,0); assert.equal(invalid.deliveries.length,0);
    assert.equal(invalid.sent.at(-1).type,'pde.attach.refused'); invalid.bridge.close();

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

    const legacy={office:'11111111-1111-4111-8111-111111111111',desk:'echo',label:'Echo',relationshipRevision:1};
    const reapproved=setup({identity:deskIdentity,officePublicJwk:office.publicJwk,prior:legacy});
    await approveChallenge(reapproved,office);
    assert.equal(reapproved.events[0].bindOfficeKey,'11111111-1111-4111-8111-111111111111');
    assert.equal(reapproved.events[0].publicJwk.x,office.publicJwk.x);
    assert.equal(reapproved.deliveries.length,1); reapproved.bridge.close();
});
