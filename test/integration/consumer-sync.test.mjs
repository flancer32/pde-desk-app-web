import test from 'node:test';
import assert from 'node:assert/strict';
import {createContainer, createWire} from '../Runtime.mjs';
const container=createContainer();
const installOfficeBridgeModule = await container.get('Pde_Desk_Web_Browser_attachment__installOfficeBridge');
const verifyDeskTrust = await container.get('Pde_Desk_Web_Browser_gateTrust__verifyGateDeskTrustEvidence');
const installOfficeBridge = (/** @type {any} */ options) => installOfficeBridgeModule({...options,verifyGateDeskTrustEvidence:verifyDeskTrust});

/** @param {()=>boolean} predicate */
const waitFor = async predicate => {
    for (let index = 0; index < 100; index++) {
        if (predicate()) return;
        await new Promise(resolve => setTimeout(resolve, 2));
    }
    assert.fail('Timed out waiting for the attachment protocol');
};

test('current Desk Core rejects version-3 stored state without mutating it', async() => {
    const wire = createWire({crypto:globalThis.crypto});
    const identity = {...await wire.createIdentity(), deskId:crypto.randomUUID()};
    const createDesk = await createContainer().get('Pde_Desk_Core_Desk__createDesk');
    const legacyState = {version:3, deskId:identity.deskId, attachments:[], gates:[], gateOrigins:[], accesses:[]};
    assert.throws(() => createDesk({wire})({identity, adapters:[], state:legacyState}), /Invalid Desk state/);
    assert.equal(legacyState.version, 3);
    assert.deepEqual(legacyState.accesses, []);
});

test('authenticated host relays on-demand Discovery, Invocation and scoped deletion without Policy synchronization', async() => {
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
    await desk.attach({office, desk:deskRoute, label:'Office', origin:'https://office.test', officePublicJwk:officeIdentity.publicJwk});
    await desk.trustGate(gateIdentity.publicJwk,{origin:'https://office.test'});

    const parent = {};
    /** @type {any[]} */ const sent = [];
    /** @type {any} */ let listener;
    const bridge = installOfficeBridge({desk, identity:deskIdentity, wire, windowObject:{parent,location:{origin:'https://desk.test'},
        addEventListener(/** @type {string} */ name, /** @type {any} */ callback){if(name === 'message') listener = callback;}, removeEventListener(){}},
        trustedOfficeOrigins:['https://office.test'], approveAttachment:async() => {assert.fail('Pinned Office must reconnect without approval');}});
    /** @type {any} */ let port;
    let currentCommunication = '';
    const attach = async() => {
        sent.length = 0;
        port = {onmessage:null, postMessage(/** @type {any} */ value){sent.push(value);}, start(){}, close(){}};
        const communication = currentCommunication = crypto.randomUUID();
        listener({source:parent, origin:'https://office.test', ports:[port], data:{type:'pde.reconnect',v:1,office,
            desk:deskRoute, deskId:deskIdentity.deskId, communication,
            nonceOffice:crypto.randomUUID(), publicJwk:officeIdentity.publicJwk}});
        await waitFor(() => sent.some((/** @type {any} */ value) => value.type === 'pde.reconnect.challenge'));
        const challenge = sent.find(value => value.type === 'pde.reconnect.challenge');
        const proof = /** @type {any} */ ({type:'pde.reconnect.proof',v:1,office,desk:deskRoute,deskId:deskIdentity.deskId,
            communication,nonceOffice:challenge.nonceOffice,nonceDesk:challenge.nonceDesk});
        const transcript=new TextEncoder().encode(JSON.stringify(['pde.office-desk.reconnect.v1','office','https://office.test','https://desk.test',
            office,deskRoute,deskIdentity.deskId,communication,proof.nonceOffice,proof.nonceDesk,
            await wire.thumbprint(officeIdentity.publicJwk),await wire.thumbprint(deskIdentity.publicJwk)]));
        proof.proof = Buffer.from(await crypto.subtle.sign('Ed25519', officeIdentity.privateKey, transcript)).toString('base64url');
        await port.onmessage({data:proof});
        await waitFor(() => sent.some((/** @type {any} */ value) => value.type === 'pde.reconnect.ready'));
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
        const firstDiscovery = await send('discovery.request', firstConsumer, {deskId:deskIdentity.deskId});
        const discoveryResult = await signedFromDesk('discovery.result');
        assert.equal(discoveryResult.body.ok, true);
        assert.deepEqual((/** @type {any[]} */ (discoveryResult.body.operations)).map(item => item.code), ['read']);
        assert.equal(discoveryResult.replyTo, wire.inspect(firstDiscovery.signed).id);
        const correlatedReply = sent.find(value => value.id === firstDiscovery.id);
        assert.equal(typeof correlatedReply?.content, 'string', 'the signed result reuses the incoming transport correlation');
        assert.equal(sent.some(value => value.content && ['policy.snapshot','consumer.inventory.request'].includes(wire.inspect(value.content).type)), false);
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
        await desk.updateConsumerPolicy(policyContext, ['read'], []);
        const liveDiscovery = await send('discovery.request', firstConsumer, {deskId:deskIdentity.deskId});
        assert.deepEqual((await signedFromDesk('discovery.result')).body.operations, []);
        assert.equal(wire.inspect(liveDiscovery.signed).type, 'discovery.request');
        assert.equal(sent.some(value => value.content && wire.inspect(value.content).type === 'policy.snapshot'), false,
            'local edits do not send a cached Policy snapshot');
        await send('discovery.request', firstConsumer, {deskId:deskIdentity.deskId});
        assert.deepEqual(desk.listConsumerPolicies().find((/** @type {any} */ item) => item.context.consumer === firstConsumer).policy, [],
            'repeated Discovery preserves the Desk-owned Policy');

        await send('discovery.request', secondConsumer, {deskId:deskIdentity.deskId});
        assert.equal(desk.listConsumerPolicies().length, 2, 'each Consumer gets its own local Policy on first request');

        listener({source:parent, origin:'https://office.test', data:{type:'pde.channel.close', office,
            desk:deskRoute, deskId:deskIdentity.deskId, communication:currentCommunication}});
        await attach();
        await send('discovery.request', secondConsumer, {deskId:deskIdentity.deskId});
        assert.equal(sent.some(value => value.content && ['consumer.inventory.request','policy.snapshot'].includes(wire.inspect(value.content).type)), false,
            'reconnect does not send a roster or retained Policy snapshots');

        const deletion = await send('consumer.deleted', firstConsumer, {deskId:deskIdentity.deskId});
        assert.equal(sent.some(value => value.id === deletion.id), false, 'one-way deletion has no fabricated response');
        assert.deepEqual(desk.listConsumerPolicies().map((/** @type {any} */ value) => value.context.consumer), [secondConsumer],
            'deletion removes only the exact scoped Consumer');
    } finally {
        bridge.close();
    }
});
