import test from 'node:test';
import assert from 'node:assert/strict';
import {createDashboardReader} from '../../web/dashboard.mjs';

const publicKey = {kty:'OKP', crv:'Ed25519', x:'public', ext:true};

test('Dashboard reader reports lifecycle states without exposing runtime data', () => {
    /** @type {{status:'initializing'|'available'|'initialization-failed'|'another-runtime-owner'|'unavailable'}} */
    let lifecycle = {status:'initializing'};
    const read = createDashboardReader({getLifecycle:() => lifecycle, getApplication:() => {throw Error('must not read');},
        getAdapters:() => [], now:() => '2026-11-12T00:00:00.000Z'});
    assert.equal(read().status, 'initializing');
    lifecycle = {status:'another-runtime-owner'};
    assert.equal(read().status, 'another-runtime-owner');
    lifecycle = {status:'initialization-failed'};
    assert.equal(read().status, 'initialization-failed');
});

test('Dashboard reader projects bounded owner-local facts and marks live observations unavailable', () => {
    const snapshot = {
        attachments:[{office:'office-id', desk:'echo', label:'Example Office', officePublicJwk:publicKey, defaultExposition:['call']}],
        gates:[{gate:'gate-id', publicJwk:{...publicKey,d:'private'}}],
        gateOrigins:[{origin:'https://gate.example',gate:'gate-id'}],
        consumers:[
            {gate:'gate-id', account:'account', consumer:'access', office:'office-id', desk:'echo', attempt:'attempt', policy:['call'], removed:false},
            {gate:'old-gate', account:'old-account', consumer:'old-access', office:'old-office', desk:'echo', attempt:'old-attempt', policy:['call'], removed:true},
        ],
        privateKey:'must not escape', unrelatedRawStorage:{secret:'must not escape'},
    };
    const read = createDashboardReader({getLifecycle:() => ({status:'available'}),
        getApplication:() => ({desk:{deskId:'desk-id', publicJwk:publicKey, snapshot:() => snapshot}}),
        getAdapters:() => [{operations:[{code:'call', definition:{document:{
            description:'Transforms text', inputSchema:{type:'object'}, outputSchema:{type:'object'},
        }}, execute(){throw Error('must not escape');}}]}],
        now:() => '2026-11-12T00:00:00.000Z'});
    const result = read();
    assert.equal(result.status, 'available');
    assert.equal(result.source, 'runtime-owner-local-snapshot');
    assert.deepEqual(result.attachments, [{office:'office-id', desk:'echo', label:'Example Office', origin:null, relationshipRevision:undefined,
        fingerprint:'public', publicKey:{kty:'OKP', crv:'Ed25519', x:'public'}}]);
    assert.deepEqual(result.trustedGates, [{origin:'https://gate.example', id:'gate-id', fingerprint:'gate-id',
        publicKey:{kty:'OKP', crv:'Ed25519', x:'public'}}]);
    assert.deepEqual(result.policies, {activeEntries:1, removedEntries:1, configuredOperationAssignments:1});
    assert.equal(result.operationCatalogSource, 'application-adapters');
    assert.deepEqual(result.operations.map((/** @type {any} */ operation) => ({code:operation.code, description:operation.description})),
        [{code:'call', description:'Transforms text'}]);
    assert.equal(Object.isFrozen(result), true);
    assert.equal(Object.isFrozen(result.operations[0].inputSchema), true);
    assert.deepEqual(result.observations, {sessions:'unavailable', consumers:'unavailable', invocations:'unavailable'});
    assert.equal(JSON.stringify(result).includes('privateKey'), false);
    assert.equal(JSON.stringify(result).includes('private'), false);
    assert.equal(JSON.stringify(result).includes('unrelatedRawStorage'), false);
    assert.equal(JSON.stringify(result).includes('old-account'), false);
    assert.equal(JSON.stringify(result).includes('attempt'), false);
    assert.equal(JSON.stringify(result).includes('permissions'), false);
});

test('Dashboard reader reports malformed snapshots as unavailable', () => {
    const read = createDashboardReader({getLifecycle:() => ({status:'available'}),
        getApplication:() => ({desk:{snapshot:() => ({attachments:[], gates:[]})}}), getAdapters:() => []});
    assert.equal(read().status, 'unavailable');
});
