import test from 'node:test';
import assert from 'node:assert/strict';
import {installOfficeBridge} from '../../web/attachment.mjs';
import {createContainer, createWire} from '../Runtime.mjs';

/** @param {()=>boolean} predicate */
const waitFor = async predicate => {
    for (let index = 0; index < 100; index++) {
        if (predicate()) return;
        await new Promise(resolve => setTimeout(resolve, 2));
    }
    assert.fail('Timed out waiting for the attachment protocol');
};

/** @param {any} value @param {'desk'|'office'} role */
const transcript = (value, role) => new TextEncoder().encode(JSON.stringify([
    'pde.office-desk.attach.v1', role, value.office, value.desk, value.deskId,
    value.communication, value.nonceOffice, value.nonceDesk,
]));

test('current Desk Core rejects version-3 stored state without mutating it', async() => {
    const wire = createWire({crypto:globalThis.crypto});
    const identity = {...await wire.createIdentity(), deskId:crypto.randomUUID()};
    const createDesk = await createContainer().get('Pde_Desk_Core_Desk__createDesk');
    const legacyState = {version:3, deskId:identity.deskId, attachments:[], gates:[], gateOrigins:[], accesses:[]};
    assert.throws(() => createDesk({wire})({identity, adapters:[], state:legacyState}), /Invalid Desk state/);
    assert.equal(legacyState.version, 3);
    assert.deepEqual(legacyState.accesses, []);
});

test('authenticated host delivery relays Wire v4 enrollment, Policy, refresh, reconnect inventory and scoped deletion', async() => {
    const wire = createWire({crypto:globalThis.crypto});
    const deskIdentity = {...await wire.createIdentity(), deskId:crypto.randomUUID()};
    const officeIdentity = await wire.createIdentity();
    const gateIdentity = await wire.createIdentity();
    const gate = await wire.thumbprint(gateIdentity.publicJwk);
    const account = crypto.randomUUID();
    const office = crypto.randomUUID();
    const firstConsumer = crypto.randomUUID();
    const secondConsumer = crypto.randomUUID();
    const deskRoute = 'echo';
    const definition = {format:'urn:pde:definition:json-schema:1', document:{description:'Read', inputSchema:{type:'object'}}};
    /** @type {string[]} */ const executions = [];
    /** @type {(value:any)=>void} */ let releaseFirst = () => {};
    const firstExecution = new Promise(resolve => {releaseFirst = resolve;});
    const createDesk = await createContainer().get('Pde_Desk_Core_Desk__createDesk');
    const desk = createDesk({wire})({identity:deskIdentity, adapters:[{operations:[{code:'read', definition,
        /** @param {any} args */ async execute(args){
        executions.push(args.marker);
        if (args.marker === 'first') return firstExecution;
        return {outcome:'execution-success', data:args.marker,
            evidence:{origin:'desk', effects:'none', reason:'Returned a controlled test value.'}};
    }}]}],
        defaultExposition:['read'], save:async() => {}});
    await desk.attach({office, desk:deskRoute, label:'Office', officePublicJwk:officeIdentity.publicJwk});
    await desk.trustGate(gateIdentity.publicJwk);

    const parent = {};
    /** @type {any[]} */ const sent = [];
    /** @type {any} */ let listener;
    const bridge = installOfficeBridge({desk, identity:deskIdentity, wire, windowObject:{parent,
        addEventListener(/** @type {string} */ name, /** @type {any} */ callback){if(name === 'message') listener = callback;}, removeEventListener(){}},
        trustedOfficeOrigins:['https://office.test'], approveAttachment:async() => {assert.fail('Pinned Office must reconnect without approval');}});
    /** @type {any} */ let port;
    let currentCommunication = '';
    /** @type {string} */ let emptySnapshot = '';
    const attach = async() => {
        sent.length = 0;
        port = {onmessage:null, postMessage(/** @type {any} */ value){sent.push(value);}, start(){}, close(){}};
        const communication = currentCommunication = crypto.randomUUID();
        listener({source:parent, origin:'https://office.test', ports:[port], data:{type:'pde.attach', office,
            desk:deskRoute, deskId:deskIdentity.deskId, label:'Office', communication,
            nonceOffice:crypto.randomUUID(), publicJwk:officeIdentity.publicJwk}});
        await waitFor(() => sent.some((/** @type {any} */ value) => value.type === 'pde.attach.challenge'));
        const challenge = sent.find(value => value.type === 'pde.attach.challenge');
        const proof = /** @type {any} */ ({type:'pde.attach.proof', office, desk:deskRoute, deskId:deskIdentity.deskId,
            communication, nonceOffice:challenge.nonceOffice, nonceDesk:challenge.nonceDesk, publicJwk:officeIdentity.publicJwk});
        proof.proof = await crypto.subtle.sign('Ed25519', officeIdentity.privateKey, transcript(proof, 'office'));
        await port.onmessage({data:proof});
        await waitFor(() => sent.some((/** @type {any} */ value) => value.type === 'pde.attached'));
        sent.length = 0;
    };
    /** @param {string} consumer */ const context = consumer => ({gate, account, office, consumer, desk:deskRoute});
    /** @param {string} type @param {string|null} consumer @param {any} body @param {string} [replyTo] */
    const send = async(type, consumer, body, replyTo) => {
        const signed = await wire.sign(wire.message(type, consumer ? context(consumer) : {gate, account, office, desk:deskRoute}, body, replyTo), gateIdentity);
        const id = crypto.randomUUID();
        await port.onmessage({data:{id, content:signed}});
        return {signed, id};
    };
    /** @param {string} type */ const signedFromDesk = async type => {
        const frame = [...sent].reverse().find((/** @type {any} */ value) => typeof value.content === 'string' && wire.inspect(value.content).type === type);
        assert.ok(frame, `expected relayed ${type}`);
        return wire.verify(frame.content, deskIdentity.publicJwk);
    };

    try {
        await attach();
        const firstEnrollment = await send('consumer.enroll', firstConsumer, {attempt:'first', deskId:deskIdentity.deskId});
        const enrollmentResult = await signedFromDesk('consumer.enrolled');
        assert.equal(enrollmentResult.body.enrolled, true);
        assert.equal(enrollmentResult.replyTo, wire.inspect(firstEnrollment.signed).id);
        const correlatedReply = sent.find(value => value.id === firstEnrollment.id);
        assert.equal(typeof correlatedReply?.content, 'string', 'the signed result reuses the incoming transport correlation');
        assert.equal((await signedFromDesk('policy.snapshot')).body.operations.length, 1);
        assert.ok(sent.some(value => value.content && wire.inspect(value.content).type === 'consumer.inventory.request'));
        assert.ok(sent.filter(value => value.content).every(value => typeof value.content === 'string'), 'signed payloads remain compact strings');

        const firstInvocation = await wire.sign(wire.message('invocation.request', context(firstConsumer),
            {deskId:deskIdentity.deskId, invocation:'first-invocation', operation:'read', arguments:{marker:'first'}}), gateIdentity);
        const firstTransportId = crypto.randomUUID();
        const firstPending = port.onmessage({data:{id:firstTransportId, content:firstInvocation}});
        await waitFor(() => executions.includes('first'));
        const secondInvocation = await send('invocation.request', firstConsumer,
            {deskId:deskIdentity.deskId, invocation:'second-invocation', operation:'read', arguments:{marker:'second'}});
        assert.deepEqual(executions, ['first', 'second']);
        assert.ok(sent.some(value => value.id === secondInvocation.id && value.content &&
            wire.inspect(value.content).body.invocation === 'second-invocation'),
        'the second same-Consumer Operation completes while the first Invocation is unresolved');
        assert.equal(sent.some(value => value.id === firstTransportId), false,
            'the unresolved first Invocation has not fabricated an early reply');
        releaseFirst({outcome:'execution-success', data:'first',
            evidence:{origin:'desk', effects:'none', reason:'Returned a controlled test value.'}});
        await firstPending;
        assert.ok(sent.some(value => value.id === firstTransportId && value.content &&
            wire.inspect(value.content).body.invocation === 'first-invocation'),
        'the first Invocation settles later with its original transport correlation');

        const policyContext = {deskId:deskIdentity.deskId, ...context(firstConsumer)};
        emptySnapshot = await desk.updateConsumerPolicy(policyContext, ['read'], []);
        await bridge.sendPolicySnapshot({context:policyContext, content:emptySnapshot});
        assert.equal(sent.at(-1).content, emptySnapshot, 'the host forwards the Core JWS bytes unchanged');
        assert.equal((await signedFromDesk('policy.snapshot')).body.operations.length, 0);
        await send('consumer.enroll', firstConsumer, {attempt:'repeat', deskId:deskIdentity.deskId});
        assert.deepEqual(desk.listConsumerPolicies().find((/** @type {any} */ item) => item.context.consumer === firstConsumer).policy, [],
            'repeat enrollment preserves the Desk-owned Policy');

        await send('consumer.enroll', secondConsumer, {attempt:'second', deskId:deskIdentity.deskId});
        const refreshRequest = await send('policy.refresh.request', firstConsumer, {deskId:deskIdentity.deskId});
        const refreshResult = await signedFromDesk('policy.refresh.result');
        assert.equal(refreshResult.body.ok, true);
        assert.equal(refreshResult.replyTo, wire.inspect(refreshRequest.signed).id);
        await send('policy.refresh.request', secondConsumer, {deskId:deskIdentity.deskId});

        const initialInventory = sent.map(value => value.content && wire.inspect(value.content))
            .find(value => value?.type === 'consumer.inventory.request');
        assert.ok(initialInventory);
        await send('consumer.inventory.result', null, {deskId:deskIdentity.deskId, ok:true, complete:true,
            consumers:[firstConsumer, secondConsumer]}, initialInventory.id);
        assert.equal(desk.listConsumerPolicies().length, 2, 'complete inventory retains enrolled Consumers');

        listener({source:parent, origin:'https://office.test', data:{type:'pde.channel.close', office,
            desk:deskRoute, deskId:deskIdentity.deskId, communication:currentCommunication}});
        await assert.rejects(bridge.sendPolicySnapshot({context:{deskId:deskIdentity.deskId, ...context(firstConsumer)},
            content:emptySnapshot}),
        /no current Desk channel/);

        await attach();
        await send('discovery.request', secondConsumer, {deskId:deskIdentity.deskId});
        const reconnectInventory = sent.map(value => value.content && wire.inspect(value.content))
            .find(value => value?.type === 'consumer.inventory.request');
        assert.ok(reconnectInventory);
        const reconnectSnapshots = sent.filter(value => value.content && wire.inspect(value.content).type === 'policy.snapshot')
            .map(value => wire.inspect(value.content));
        assert.deepEqual(reconnectSnapshots.map(value => value.context.consumer).sort(), [firstConsumer, secondConsumer].sort(),
            'reconnect sends retained Consumer snapshots');
        assert.deepEqual(reconnectSnapshots.find(value => value.context.consumer === firstConsumer).body.operations, [],
            'the empty local Policy is represented by a complete empty snapshot');

        const deletion = await send('consumer.deleted', firstConsumer, {deskId:deskIdentity.deskId});
        assert.equal(sent.some(value => value.id === deletion.id), false, 'one-way deletion has no fabricated response');
        assert.deepEqual(desk.listConsumerPolicies().map((/** @type {any} */ value) => value.context.consumer), [secondConsumer],
            'deletion removes only the exact scoped Consumer');
        await send('consumer.inventory.result', null, {deskId:deskIdentity.deskId, ok:true, complete:true,
            consumers:[secondConsumer]}, reconnectInventory.id);
        assert.deepEqual(desk.listConsumerPolicies().map((/** @type {any} */ value) => value.context.consumer), [secondConsumer],
            'complete reconnect inventory retains present Consumers');
    } finally {
        bridge.close();
    }
});
