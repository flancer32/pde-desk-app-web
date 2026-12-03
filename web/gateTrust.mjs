// @ts-check
/** @namespace Pde_Desk_Web_Browser_gateTrust @description Validates signed Gate trust evidence for the browser Desk. */

/** Validate the signed Gate evidence before it crosses into Desk Core. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const PROOF_FIELDS = 'account,attempt,challengeId,deskId,expiresAt,gate,issuedAt,nonce,officeId,origin,publicJwk,purpose,signature';

/** @param {unknown} value @returns {Uint8Array} */
function decodeToken(value) {
    if (typeof value !== 'string' || !TOKEN.test(value)) throw Error('Gate trust token invalid');
    const bytes = Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/').padEnd(44,'=')),char=>char.charCodeAt(0));
    const canonical = btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    if (bytes.byteLength !== 32 || canonical !== value) throw Error('Gate trust token invalid');
    return bytes;
}

/** @param {unknown} value @returns {Uint8Array} */
function decodeSignature(value) {
    if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(value)) throw Error('Gate trust signature invalid');
    const bytes = Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/').padEnd(88,'=')),char=>char.charCodeAt(0));
    const canonical = btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    if (bytes.byteLength !== 64 || canonical !== value) throw Error('Gate trust signature invalid');
    return bytes;
}

/** @param {any} options @returns {Promise<any>} */
export async function verifyGateDeskTrustEvidence(options) {
    const {identity,proof,expected,wire,crypto = globalThis.crypto,now = Date.now()} = options;
    if (!identity || Object.keys(identity).sort().join(',') !== 'id,publicJwk' ||
        identity.publicJwk?.kty !== 'OKP' || identity.publicJwk?.crv !== 'Ed25519' ||
        Object.keys(identity.publicJwk).sort().join(',') !== 'crv,kty,x' || typeof identity.publicJwk.x !== 'string' ||
        !proof || Object.keys(proof).sort().join(',') !== PROOF_FIELDS || proof.purpose !== 'desk-trust-v1')
        throw Error('Gate trust evidence shape invalid');
    const {origin,officeId,deskId,account,attempt} = expected;
    let url;
    try {url = new URL(origin);} catch {throw Error('Gate trust origin invalid');}
    if (url.protocol !== 'https:' || url.origin !== origin ||
        ![officeId,deskId,account,proof.challengeId].every(value => typeof value === 'string' && UUID.test(value)) ||
        proof.origin !== origin || proof.officeId !== officeId || proof.deskId !== deskId || proof.account !== account ||
        proof.attempt !== attempt || proof.gate !== identity.id ||
        typeof proof.nonce !== 'string' || typeof proof.signature !== 'string' ||
        !Number.isSafeInteger(proof.issuedAt) || !Number.isSafeInteger(proof.expiresAt) ||
        proof.issuedAt > now + 30000 || proof.expiresAt <= now || proof.expiresAt <= proof.issuedAt ||
        proof.expiresAt - proof.issuedAt > 60000) throw Error('Gate trust evidence context invalid or expired');
    decodeToken(attempt); decodeToken(proof.nonce);
    if (proof.publicJwk?.kty !== 'OKP' || proof.publicJwk?.crv !== 'Ed25519' ||
        Object.keys(proof.publicJwk).sort().join(',') !== 'crv,kty,x' || proof.publicJwk.x !== identity.publicJwk.x ||
        await wire.thumbprint(identity.publicJwk) !== identity.id) throw Error('Gate trust identity mismatch');
    const transcript = new TextEncoder().encode(JSON.stringify(['pde.gate.desk-trust.v1',proof.challengeId,origin,
        proof.gate,account,officeId,deskId,attempt,proof.nonce,proof.issuedAt,proof.expiresAt]));
    const key = await crypto.subtle.importKey('jwk',identity.publicJwk,'Ed25519',false,['verify']);
    if (!await crypto.subtle.verify('Ed25519',key,decodeSignature(proof.signature),transcript))
        throw Error('Gate trust signature failed');
    return Object.freeze({gateId:identity.id,publicJwk:Object.freeze({kty:'OKP',crv:'Ed25519',x:identity.publicJwk.x}),
        origin,expiresAt:proof.expiresAt,identityUrl:origin+'/api/publisher/identity',fingerprint:identity.id});
}

