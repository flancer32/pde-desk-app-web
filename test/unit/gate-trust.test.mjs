import test from 'node:test';
import assert from 'node:assert/strict';
import {createWire} from '../Runtime.mjs';
import {verifyGateDeskTrustEvidence} from '../../web/gateTrust.mjs';

const wire=createWire({crypto:globalThis.crypto});
const origin='https://gate.example',account='11111111-1111-4111-8111-111111111111',
    officeId='22222222-2222-4222-8222-222222222222',deskId='33333333-3333-4333-8333-333333333333';

async function fixture() {
    const gate=await wire.createIdentity(),attempt=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url'),
        nonce=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url'),now=Date.now(),
        identity={id:gate.id,publicJwk:{kty:'OKP',crv:'Ed25519',x:gate.publicJwk.x}},
        proof=/** @type {any} */ ({purpose:'desk-trust-v1',challengeId:crypto.randomUUID(),origin,gate:gate.id,account,officeId,deskId,attempt,nonce,
            issuedAt:now,expiresAt:now+30000,publicJwk:identity.publicJwk});
    const transcript=['pde.gate.desk-trust.v1',proof.challengeId,origin,proof.gate,account,officeId,deskId,attempt,nonce,
        proof.issuedAt,proof.expiresAt];
    proof.signature=Buffer.from(await crypto.subtle.sign('Ed25519',gate.privateKey,new TextEncoder().encode(JSON.stringify(transcript)))).toString('base64url');
    return {gate,identity,proof,attempt,now};
}

test('Desk verifies Gate publisher evidence bound to the active Office, Desk and attempt',async()=>{
    const value=await fixture(),expected={origin,account,officeId,deskId,attempt:value.attempt};
    const verified=await verifyGateDeskTrustEvidence({...value,expected,wire,now:value.now});
    assert.deepEqual(verified,{gateId:value.gate.id,publicJwk:value.identity.publicJwk,origin,
        identityUrl:origin+'/api/publisher/identity',fingerprint:value.gate.id,expiresAt:value.proof.expiresAt});
    await assert.rejects(verifyGateDeskTrustEvidence({...value,expected:{...expected,officeId:deskId},wire,now:value.now}),/context invalid/);
    await assert.rejects(verifyGateDeskTrustEvidence({...value,expected:{...expected,origin:'https://other-gate.example'},wire,now:value.now}),/context invalid/);
    const substitutedAttempt=(expected.attempt[0]==='A'?'B':'A')+expected.attempt.slice(1);
    await assert.rejects(verifyGateDeskTrustEvidence({...value,proof:{...value.proof,attempt:substitutedAttempt},expected,wire,now:value.now}),
        /context invalid|signature failed/);
    await assert.rejects(verifyGateDeskTrustEvidence({...value,expected,wire,now:value.proof.expiresAt}),/expired/);
});

test('Desk rejects noncanonical proof fields and malformed signed material',async()=>{
    const value=await fixture(),expected={origin,account,officeId,deskId,attempt:value.attempt};
    await assert.rejects(verifyGateDeskTrustEvidence({...value,proof:{...value.proof,extra:true},expected,wire,now:value.now}),/shape invalid/);
    await assert.rejects(verifyGateDeskTrustEvidence({...value,proof:{...value.proof,signature:'A'.repeat(86)},expected,wire,now:value.now}),
        /signature failed|identity/);
});
