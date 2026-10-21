import test from 'node:test';
import assert from 'node:assert/strict';
import Container from '@teqfw/di';
import NamespaceRegistry from '@teqfw/di/node/registry/namespace';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as rules from '@flancer32/pde-wire/rules';
import {deskHandshake} from '@flancer32/pde-desk-app-web/session';
async function fixture(options = {}) {
    const appRoot = fileURLToPath(new URL('../../', import.meta.url));
    const namespaces = await new NamespaceRegistry({fs, path, appRoot}).build();
    const container = new Container({namespaces: [
        ...namespaces.map(({prefix, dirAbs, ext}) => ({prefix, target: dirAbs, defaultExt: ext})),
        {prefix: 'Fixture_', target: fileURLToPath(new URL('./', import.meta.url)), defaultExt: '.mjs'},
    ], preprocessors: ['Fixture_Policy$']});
    const security = await container.get('Pde_Wire_Security$');
    const limits = {maxBytes: 65536, maxDepth: 24, maxTokens: 8192};
    const pair = await crypto.subtle.generateKey('Ed25519', false, ['sign', 'verify']);
    const exported = await crypto.subtle.exportKey('jwk', pair.publicKey);
    const gateKey = {kty: 'OKP', crv: 'Ed25519', x: exported.x};
    const gate = await security.thumbprint({publicJwk: gateKey});
    const tuple = {account: crypto.randomUUID(), office: crypto.randomUUID(), desk: crypto.randomUUID()};
    const sign = message => security.signLogical({message, key: pair.privateKey, publicJwk: gateKey, limits});
    const desk = await deskHandshake({...options, security, rules, checkHandshakeContext: rules.checkHandshakeContext, limits, tuple,
        sample: () => ({ms: 500, epoch: 'desk', continuous: true}),
        bounds: {rate: {numerator: 0n, denominator: 1n}, epsilonMs: 0, epsilonNowMs: 0}});
    await assert.rejects(desk.invocation('a.b.c')); assert.equal(desk.executionCount, 0);
    const attempt = await security.nonce(), establishment = await security.nonce();
    const hello = await sign({kind: 'session.hello', lv: 1, gate, account: tuple.account, desk: tuple.desk,
        attempt, mode: 'new', establishment, g1Ms: 1000, priorAuthorization: null, gateKey, deskKey: null, gateNonce: await security.nonce()});
    await desk.hello(hello, gateKey);
    const challenge = await desk.approve();
    const confirm = await sign({kind: 'session.confirm', lv: 1, gate, account: tuple.account, desk: tuple.desk, attempt,
        helloHash: await security.compactHash({compact: hello, limits}),
        challengeHash: await security.compactHash({compact: challenge, limits}), g4Ms: 1002});
    const session = await desk.confirm(confirm);
    const approval = await desk.approveMount();
    await desk.acceptance(); const publication = await desk.publication();
    const request = seq => sign({kind: 'invocation.request', lv: 1, gate, account: tuple.account, desk: tuple.desk,
        session: session.session, authorization: approval.authorization, seq, invocation: crypto.randomUUID(),
        route: {office: tuple.office, attempt: awaitNonce}, operation: 'call', operator: {id: crypto.randomUUID()},
        startMs: 1002, timeoutMs: 500, arguments: {text: 'Signed group Echo'}});
    const awaitNonce = await security.nonce();
    const verify = compact => security.verifySignature({compact, publicJwk: desk.publicJwk, limits});
    return {desk, request, verify, sign, publication};
}
test('signed Desk Group Echo succeeds once; duplicate and current revoked Grant reject', async () => {
    const f = await fixture(), request = await f.request('0');
    const result = await f.verify(await f.desk.invocation(request));
    assert.equal(result.message.outcome, 'execution-success'); assert.deepEqual({...result.message.data}, {text: 'Signed group Echo'});
    assert.equal(f.desk.executionCount, 1);
    await assert.rejects(f.desk.invocation(request), {code: 'REPLAY_REJECTED'});
    f.desk.revokeOperation('call');
    assert.equal((await f.verify(await f.desk.invocation(await f.request('1')))).message.outcome, 'not-executed');
    assert.equal(f.desk.executionCount, 1);
});
test('forged signature never reserves the subsequent authentic request', async () => {
    const f = await fixture(), request = await f.request('0');
    const parts = request.split('.'), bytes = Buffer.from(parts[2], 'base64url'); bytes[0] ^= 1; parts[2] = bytes.toString('base64url');
    await assert.rejects(f.desk.invocation(parts.join('.'))); assert.equal(f.desk.executionCount, 0);
    assert.equal((await f.verify(await f.desk.invocation(request))).message.outcome, 'execution-success');
    assert.equal(f.desk.executionCount, 1);
});

test('signed Desk Group empty Grants publish no Definitions and prevent adapter dispatch', async () => {
    const f = await fixture({initialGrants: []});
    const publication = await f.verify(f.publication);
    assert.deepEqual(publication.message.snapshot.operations, []);
    assert.equal((await f.verify(await f.desk.invocation(await f.request('0')))).message.outcome, 'not-executed');
    assert.equal(f.desk.executionCount, 0);
});
