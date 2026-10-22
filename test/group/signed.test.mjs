import test from 'node:test';
import assert from 'node:assert/strict';
import Container from '@teqfw/di';
import NamespaceRegistry from '@teqfw/di/node/registry/namespace';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as rules from '@flancer32/pde-wire/rules';
import {deskHandshake} from '@flancer32/pde-desk-app-web/session';
import {deskHandshake as coreHandshake} from '@flancer32/pde-desk-core/session';
import {createIdentity} from '@flancer32/pde-desk-rt-web/identity';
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
    const settings = {...options, security, rules, checkHandshakeContext: rules.checkHandshakeContext, limits, tuple,
        sample: () => ({ms: 500, epoch: 'desk', continuous: true}),
        bounds: {rate: {numerator: 0n, denominator: 1n}, epsilonMs: 0, epsilonNowMs: 0}};
    const identity = await createIdentity();
    const desk = options.adapters ? await coreHandshake({...settings, identity}) : await deskHandshake({...settings, identity});
    if (!options.smoke) {await assert.rejects(desk.invocation('a.b.c')); assert.equal(desk.executionCount, 0);}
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
    const request = (seq, changes = {}) => sign({kind: 'invocation.request', lv: 1, gate, account: tuple.account, desk: tuple.desk,
        session: session.session, authorization: approval.authorization, seq, invocation: crypto.randomUUID(),
        route: {office: tuple.office, attempt: awaitNonce}, operation: 'call', operator: {id: crypto.randomUUID()},
        startMs: 1002, timeoutMs: 500, arguments: {text: 'Signed group Echo'}, ...changes});
    const awaitNonce = await security.nonce();
    const verify = compact => security.verifySignature({compact, publicJwk: desk.publicJwk, limits});
    const provider = await container.get('Pde_Wire_Api_Crypto$');
    const signRaw = message => provider.signCompact({payloadBytes: new TextEncoder().encode(JSON.stringify(message)),
        key: pair.privateKey, publicJwk: gateKey, protectedHeader: {alg: 'Ed25519', typ: 'pde+jws', kid: gate}});
    return {desk, identity, settings, tuple, approval, session, request, verify, sign, signRaw, publication, security, gateKey, limits};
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

const success = data => ({outcome: 'execution-success', data,
    evidence: {origin: 'desk', effects: 'none', reason: 'Computed harmless result'}});
const operation = (code, execute = success) => ({code, definition: {format: 'urn:pde:definition:json-schema:1',
    document: {description: 'Harmless computation for ' + code, input: {type: 'object'}, output: {}}}, execute});
test('signed generic Desk composes two independent adapters with multiple Operations and current Grants', async () => {
    const calls = [];
    const execute = code => (args, context) => {
        calls.push(code); assert.deepEqual(Object.keys(context), ['invocationId']);
        return success({code, args});
    };
    const f = await fixture({adapters: [{operations: [operation('alpha', execute('alpha')), operation('hidden', execute('hidden'))]},
        {operations: [operation('zeta', execute('zeta'))]}], initialGrants: ['zeta', 'alpha']});
    const publication = (await f.verify(f.publication)).message;
    assert.equal(publication.revision, '0');
    assert.deepEqual(publication.snapshot.operations.map(op => op.code), ['alpha', 'zeta']);
    for (const op of publication.snapshot.operations) assert.deepEqual(JSON.parse(JSON.stringify(op.definition)), operation(op.code).definition);
    for (const [index, code] of ['alpha', 'zeta', 'hidden', 'missing'].entries()) {
        const request = await f.request(String(index), {operation: code, arguments: {nested: [null, {text: code}]}});
        const result = (await f.verify(await f.desk.invocation(request))).message;
        assert.equal(result.requestHash, await f.security.compactHash({compact: request, limits: f.limits}));
        assert.equal(result.outcome, index < 2 ? 'execution-success' : 'not-executed');
        if (index < 2) assert.deepEqual(JSON.parse(JSON.stringify(result.data)), {code, args: {nested: [null, {text: code}]}});
        await assert.rejects(f.desk.invocation(request), {code: 'REPLAY_REJECTED'});
    }
    f.desk.revokeOperation('zeta');
    assert.equal((await f.verify(await f.desk.invocation(await f.request('4', {operation: 'zeta'})))).message.outcome, 'not-executed');
    assert.deepEqual(calls, ['alpha', 'zeta']);
});

test('malformed Definitions including ungranted Operations fail initialization through installed Wire', async () => {
    const cyclic = {}; cyclic.self = cyclic;
    const baseline = operation('broken').definition;
    for (const definition of [
        {format: 'urn:pde:definition:json-schema:1', document: {}},
        {...baseline, extra: true},
        {...baseline, document: {...baseline.document, input: {type: 'nonsense'}}},
        {format: 'urn:example:custom', document: {value: NaN}},
        {format: 'urn:example:custom', document: cyclic},
    ]) {
        await assert.rejects(fixture({adapters: [{operations: [{...operation('broken'), definition}]}], initialGrants: []}),
            /Invalid Resource Operation Definition: broken/);
    }
});

test('signed generic Desk preserves all outcomes and uncertainty without signing invalid executor data', async () => {
    for (const outcome of ['execution-success', 'execution-error', 'not-executed', 'unknown-outcome', 'throw', 'reject', 'invalid', 'invalid-data']) {
        const expected = {outcome, data: {detail: ['resource', 1]}, evidence: {
            origin: outcome === 'execution-error' ? 'resource' : 'desk',
            effects: outcome === 'not-executed' ? 'none' : 'possible', reason: 'Resource-specific result'}};
        const execute = () => {
            if (outcome === 'throw') throw Error('SECRET');
            if (outcome === 'reject') return Promise.reject(Error('SECRET'));
            if (outcome === 'invalid') return {outcome: 'not-executed', evidence: {origin: 'desk', effects: 'possible', reason: 'Contradiction'}};
            if (outcome === 'invalid-data') return success({invalid: undefined});
            return expected;
        };
        const f = await fixture({adapters: [{operations: [operation('call', execute)]}], initialGrants: ['call']});
        const request = await f.request('0');
        if (outcome === 'invalid-data') await assert.rejects(f.desk.invocation(request));
        else {
            const result = (await f.verify(await f.desk.invocation(request))).message;
            const input = (await f.security.verifySignature({compact: request, publicJwk: f.gateKey, limits: f.limits})).message;
            assert.equal(result.invocation, input.invocation);
            assert.equal(result.requestHash, await f.security.compactHash({compact: request, limits: f.limits}));
            if (['throw', 'reject', 'invalid'].includes(outcome)) {
                assert.equal(result.outcome, 'unknown-outcome'); assert.equal(result.evidence.effects, 'unknown');
                assert.doesNotMatch(JSON.stringify(result), /SECRET/);
            } else {
                assert.equal(result.outcome, outcome);
                assert.deepEqual(JSON.parse(JSON.stringify(result.data)), expected.data);
                assert.deepEqual({...result.evidence}, expected.evidence);
            }
        }
        assert.equal(f.desk.executionCount, 1);
        await assert.rejects(f.desk.invocation(request), {code: 'REPLAY_REJECTED'});
    }
});

test('signed Echo adapter refuses malformed arguments before harmless Resource execution', async () => {
    const f = await fixture();
    const refused = (await f.verify(await f.desk.invocation(await f.request('0', {
        arguments: {text: 'invalid', extra: true},
    })))).message;
    assert.equal(refused.outcome, 'not-executed');
    assert.equal(refused.evidence.effects, 'none');
    assert.equal(Object.hasOwn(refused, 'data'), false);
    assert.equal(f.desk.executionCount, 1, 'Core counts adapter validation attempts, not Resource effects');
    const accepted = (await f.verify(await f.desk.invocation(await f.request('1')))).message;
    assert.equal(accepted.outcome, 'execution-success');
    assert.deepEqual({...accepted.data}, {text: 'Signed group Echo'});
    assert.equal(f.desk.executionCount, 2);
});


async function reconnect(f, {changeHello = {}, previousConfirm = null} = {}) {
    const desk = await deskHandshake({...f.settings, identity: f.identity, relationship: f.desk.relationship()});
    const helloMessage = {kind: 'session.hello', lv: 1, gate: f.approval.gate,
        account: f.tuple.account, desk: f.tuple.desk, attempt: await f.security.nonce(), mode: 'existing',
        establishment: null, priorAuthorization: f.approval.authorization, g1Ms: 1000,
        gateKey: f.gateKey, deskKey: desk.thumbprint, gateNonce: await f.security.nonce(), ...changeHello};
    const hello = await f.sign(helloMessage);
    await desk.hello(hello, f.gateKey);
    const challenge = await desk.approve();
    const confirm = await f.sign({kind: 'session.confirm', lv: 1, gate: f.approval.gate,
        account: f.tuple.account, desk: f.tuple.desk, attempt: helloMessage.attempt,
        helloHash: await f.security.compactHash({compact: hello, limits: f.limits}),
        challengeHash: await f.security.compactHash({compact: challenge, limits: f.limits}), g4Ms: 1002});
    const session = await desk.confirm(previousConfirm ?? confirm);
    await desk.publication();
    return {desk, session, hello, challenge, confirm};
}
test('signed existing Desk Session preserves Authorization, isolates replay, and rejects altered relationship evidence', async () => {
    const f = await fixture();
    const old = await f.request('0'); await f.desk.invocation(old);
    const restored = await reconnect(f);
    assert.notEqual(restored.session.session, f.session.session);
    assert.equal(restored.desk.relationship().approval.authorization, f.approval.authorization);
    await assert.rejects(restored.desk.invocation(old), {code: 'CONTEXT_MISMATCH'});
    const request = await f.request('0', {session: restored.session.session});
    const valid = await f.security.verifySignature({compact: request, publicJwk: f.gateKey, limits: f.limits});
    for (const seq of ['01', '-1', '18446744073709551616', 0])
        await assert.rejects(restored.desk.invocation(await f.signRaw({...valid.message, seq})));
    assert.equal((await f.verify(await restored.desk.invocation(request))).message.outcome, 'execution-success');
    await assert.rejects(restored.desk.invocation(request), {code: 'REPLAY_REJECTED'});
    await assert.rejects(reconnect(f, {previousConfirm: restored.confirm}));
    const replayed = await deskHandshake({...f.settings, identity: f.identity, relationship: f.desk.relationship()});
    await replayed.hello(restored.hello, f.gateKey);
    const newChallenge = await replayed.approve();
    assert.notEqual(newChallenge, restored.challenge, 'Replayed Hello receives a fresh challenge, never a replayed Session');
    await assert.rejects(replayed.confirm(restored.confirm));
    assert.equal(replayed.executionCount, 0);
    for (const changeHello of [{priorAuthorization: await f.security.nonce()}, {account: crypto.randomUUID()},
        {deskKey: await f.security.nonce()}, {mode: 'new', priorAuthorization: null, establishment: await f.security.nonce(), deskKey: null}])
        await assert.rejects(reconnect(f, {changeHello}));
    const missing = await deskHandshake({...f.settings, identity: f.identity});
    await assert.rejects(missing.hello(restored.hello, f.gateKey));
    await assert.rejects(restored.desk.approveMount()); await assert.rejects(restored.desk.acceptance());
    assert.equal(restored.desk.executionCount, 1);
});
test('signed existing empty Mount stays nonexecutable and changed exported content fails closed', async () => {
    const empty = await fixture({initialGrants: []}), restored = await reconnect(empty);
    const request = await empty.request('0', {session: restored.session.session});
    assert.equal((await empty.verify(await restored.desk.invocation(request))).message.outcome, 'not-executed');
    assert.equal(restored.desk.executionCount, 0);
    const f = await fixture(), relationship = f.desk.relationship();
    const changed = {...f, settings: {...f.settings, adapters: [{operations: [operation('call')]}]}};
    await assert.rejects(reconnect(changed), /rejected/);
    relationship.snapshot.contentHash = await f.security.nonce();
    await assert.rejects(deskHandshake({...f.settings, identity: f.identity, relationship}));
    const identity = await createIdentity();
    await assert.rejects(deskHandshake({...f.settings, identity, relationship: f.desk.relationship()}));
});

test('installed signed Desk repeats no revocation acknowledgment before its durable callback succeeds', async () => {
    for (const fails of [false, true]) {
        const entered = Promise.withResolvers(), release = Promise.withResolvers();
        const f = await fixture({onRevoke: async () => {
            entered.resolve(); await release.promise;
            if (fails) throw Error('Storage commit rejected');
        }});
        const request = await f.request('0');
        const first = f.desk.revokeOperation('call').then(() => 'success', () => 'failure');
        await entered.promise;
        let acknowledged = false;
        const second = f.desk.revokeOperation('call').then(() => {
            acknowledged = true; return 'success';
        }, () => 'failure');
        await Promise.resolve(); await Promise.resolve();
        try {
            assert.equal(acknowledged, false);
            await assert.rejects(f.desk.invocation(request));
            assert.equal(f.desk.executionCount, 0);
        } finally {release.resolve();}
        assert.deepEqual(await Promise.all([first, second]), fails ? ['failure', 'failure'] : ['success', 'success']);
        if (fails) await assert.rejects(f.desk.revokeOperation('call'), /Storage commit rejected/);
    }
});

test('signed Desk Group revision one preserves approval and old Session denies revoked call after durable reduction', async () => {
    const committed = [];
    const f = await fixture({onSnapshot: async record => {committed.push(structuredClone(record));}});
    const initial = await f.verify(f.publication);
    await f.desk.revokeOperation('call');
    assert.equal(committed.length, 1);
    assert.equal(committed[0].snapshot.revision, '1');
    assert.deepEqual(committed[0].grants, []);
    assert.deepEqual(committed[0].approval.initialGrants, ['call']);
    const compact = await f.desk.publication();
    const updated = await f.verify(compact);
    assert.equal(updated.message.revision, '1');
    assert.deepEqual(updated.message.snapshot.operations, []);
    assert.equal(updated.message.authorization, initial.message.authorization);
    assert.equal(updated.message.session, initial.message.session);
    assert.notEqual(updated.message.contentHash, initial.message.contentHash);
    assert.equal(updated.message.contentHash, (await f.security.snapshotDigest({snapshot: updated.message.snapshot, limits: f.limits})).contentHash);
    const result = await f.verify(await f.desk.invocation(await f.request('0')));
    assert.equal(result.message.outcome, 'not-executed'); assert.equal(f.desk.executionCount, 0);
    await f.desk.revokeOperation('call'); assert.equal(committed.length, 1);
    await assert.rejects(f.desk.publication());
});


test('Group Smoke: one authorized signed Desk Echo result', async () => {
    const f = await fixture({smoke: true});
    const result = await f.verify(await f.desk.invocation(await f.request('0')));
    assert.equal(result.message.outcome, 'execution-success');
    assert.deepEqual({...result.message.data}, {text: 'Signed group Echo'});
    assert.equal(f.desk.executionCount, 1);
});
