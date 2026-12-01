import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskCapabilities} from '../../web/capabilities.mjs';

function fixture({embedded = false, attached = false, selectedOffice = null} = {}) {
    /** @type {any} */ const calls = {gate:[], removedGates:[], detachedOffices:[], policies:[], policyReads:0, reset:0, settings:null, confirmations:[]};
    const officeId=selectedOffice??'office-id';
    let lifecycle = {status:'available'};
    let confirmation = true;
    const windowObject = /** @type {any} */ ({parent:null, crypto:{subtle:{digest:async() => new Uint8Array(32)}},
        indexedDB:{deleteDatabase:name => {calls.resetDatabase=name; const request={}; queueMicrotask(() => request.onsuccess()); return request;}},
        location:{reload:() => {calls.reload=true;},search:selectedOffice?`?office=${selectedOffice}`:''}, confirm:message => {calls.confirmations.push(message); return confirmation;}});
    windowObject.parent = embedded ? {} : windowObject;
    const desk = {deskId:'desk-id', publicJwk:{kty:'OKP', crv:'Ed25519', x:'public'},
        snapshot:() => ({attachments:attached ? [{office:officeId,desk:'route',label:'Office',relationshipRevision:1},
            {office:'other-office',desk:'other',label:'Other',relationshipRevision:2}] : [], gates:[{gate:'gate-id',publicJwk:{kty:'OKP',crv:'Ed25519',x:'gate-public'}}], gateOrigins:[], consumers:[]}),
        trustGate:async key => {calls.gate.push(key); return 'gate-id';},
        removeGate:async gate=>{calls.removedGates.push(gate);},
        detach:async office=>{calls.detachedOffices.push(office);},
        listConsumerPolicies:() => {calls.policyReads++; return [{context:{deskId:'desk-id',gate:'gate-id',account:'account-id',
            consumer:'consumer-id',office:'office-id',desk:'desk'},officeLabel:'Office',
        gateOAuthStatus:'unknown',policy:['call']}];},
        updateConsumerPolicy:async(context, expected, codes) => {calls.policies.push({context,expected,codes});}};
    const presentationWindow = {documentToken:embedded ? {} : null, renewChannel:() => {calls.reset++; return true;}};
    const state = {mounted:false, mounting:false};
    const policyContext = {deskId:'desk-id',gate:'gate-id',account:'account-id',consumer:'consumer-id',office:'office-id',desk:'desk'};
    const presentation = {settings:input => {calls.settings = input; input.container.append(input.document.createElement('form'));}};
    const application = {desk, async resetDeskInstallation({onBlocked}) {
        calls.closed=true;calls.resetDatabase='pde-desk';onBlocked?.();
    }};
    const capabilities = createDeskCapabilities({getLifecycle:() => lifecycle, getApplication:() => application,
        getAdapters:() => [{operations:[{code:'call', definition:{document:{description:'Call', inputSchema:{type:'object'}}}}]}],
        getPresentationWindow:() => presentationWindow, trustedOfficeOrigins:['https://office.example'], windowObject,
        presentation, getPresentation:() => ({settingsReady() {calls.settingsReady = true;}}), settingsState:state});
    return {capabilities,calls,windowObject,policyContext,setConfirmation:value => {confirmation = value;},setLifecycle:value => {lifecycle = value;}};
}

test('Resource receives only the bounded infrastructure capability surface', async() => {
    const {capabilities,calls,policyContext,setConfirmation} = fixture();
    assert.deepEqual(Object.keys(capabilities).sort(), ['approveGateKey','getAdminAvailability','mountResourceSettings','removeGateTrust','removeOfficeAttachment',
        'mountPolicyEditor','readLocalInstallation','requestOfficeAttachmentApproval','resetDeskInstallation','resetPresentationChannel','saveLocalPolicy'].sort());
    const model = capabilities.readLocalInstallation();
    assert.equal(model.status, 'available');
    assert.equal(model.installation.id, 'desk-id');
    assert.equal('privateKey' in model.installation, false);
    assert.equal(await capabilities.requestOfficeAttachmentApproval({office:'office', desk:'route', origin:'https://office.example',
        publicJwk:{kty:'OKP', crv:'Ed25519', x:'office-public'}, continuity:'new'}), true);
    assert.match(calls.confirmations[0], /Office key: 00:00:00:00:00:00:00:00/);
    assert.deepEqual(await capabilities.approveGateKey({publicJwk:{kty:'OKP', crv:'Ed25519', x:'gate-public'}}),
        {status:'approved', gate:'gate-id'});
    assert.equal(calls.gate.length, 1);
    await assert.rejects(capabilities.approveGateKey({publicJwk:{kty:'OKP', crv:'Ed25519', x:'private', d:'secret'}}),
        /public Ed25519 Gate key/);
    assert.equal(calls.gate.length, 1, 'a private Gate key is rejected before reaching Core');
    assert.match(calls.confirmations.at(-1), /independently verified Gate public key/);
    calls.gate.length = 0;
    calls.confirmations.length = 0;
    setConfirmation(false);
    assert.deepEqual(await capabilities.approveGateKey({publicJwk:{kty:'OKP', crv:'Ed25519', x:'gate-public'}}),
        {status:'cancelled'});
    assert.deepEqual(calls.gate, [], 'cancelled Person confirmation never reaches Core');
    setConfirmation(true);
    assert.deepEqual(await capabilities.removeGateTrust({gate:'gate-id'}),{status:'removed',gate:'gate-id'});
    assert.deepEqual(calls.removedGates,['gate-id']);
    assert.match(calls.confirmations.at(-1),/blocks automatic trust recovery/);
    calls.removedGates.length=0;setConfirmation(false);
    assert.deepEqual(await capabilities.removeGateTrust({gate:'gate-id'}),{status:'cancelled'});
    assert.deepEqual(calls.removedGates,[],'cancelled removal never reaches Desk Core');
    setConfirmation(true);
    assert.deepEqual(await capabilities.saveLocalPolicy({context:policyContext, expectedPolicy:['call'], operationCodes:[], operationNotes:{call:'Resource-specific note.'}}),
        {status:'saved', operationCodes:[]});
    assert.deepEqual(calls.policies, [{context:policyContext, expected:['call'], codes:[]}]);
    assert.equal(capabilities.resetPresentationChannel(), false, 'standalone documents cannot reset a presentation channel');
    assert.deepEqual(await capabilities.resetDeskInstallation(), {status:'reset'});
    assert.equal(calls.resetDatabase, 'pde-desk');
    assert.equal(calls.closed, true);
    assert.equal(calls.reload, true);
    assert.match(calls.confirmations.at(-1), /Telegram account settings and session are stored separately/);
    const container = {children:[], replaceChildren(...children) {this.children = children;}, append(child) {this.children.push(child);}};
    const document = {createElement:tag => ({tag})};
    assert.equal(capabilities.mountResourceSettings({container, document}), 'mounted');
    assert.deepEqual(calls.settings.operations.map(item => item.code), ['call']);
    assert.deepEqual(Object.keys(calls.settings).sort(), ['container','document','operations','observations'].sort());
});

test('Desk Runtime Owner can revoke a saved Office attachment with explicit confirmation', async() => {
    const officeId='11111111-1111-4111-8111-111111111111';
    const {capabilities,calls,setConfirmation} = fixture({attached:true,selectedOffice:officeId});
    await assert.rejects(capabilities.removeOfficeAttachment({office:'other-office',relationshipRevision:2}),/selected Office context/);
    assert.deepEqual(await capabilities.removeOfficeAttachment({office:officeId,relationshipRevision:1}), {status:'removed',office:officeId,relationshipRevision:1});
    assert.deepEqual(calls.detachedOffices, [officeId]);
    setConfirmation(false);
    assert.deepEqual(await capabilities.removeOfficeAttachment({office:officeId,relationshipRevision:1}), {status:'cancelled'});
    assert.deepEqual(calls.detachedOffices, [officeId]);
});
test('embedded Runtime Owner may administer local Policy while Gate trust remains standalone-only', async() => {
    const {capabilities,calls,policyContext} = fixture({embedded:true});
    const availability = capabilities.getAdminAvailability();
    assert.equal(availability.trust.available, false);
    assert.equal(availability.policy.available, true);
    assert.equal(availability.reset.available, true);
    await assert.rejects(capabilities.approveGateKey({publicJwk:{}, confirmed:true}), /Open this Desk directly/);
    await assert.rejects(capabilities.removeGateTrust({gate:'gate-id'}), /Open this Desk directly/);
    assert.deepEqual(await capabilities.saveLocalPolicy({context:policyContext, expectedPolicy:['call'], operationCodes:[]}),
        {status:'saved', operationCodes:[]});
    assert.deepEqual(calls.policies.at(-1), {context:policyContext, expected:['call'], codes:[]});
    assert.equal(capabilities.resetPresentationChannel(), true);
    assert.equal(calls.reset, 1);
    await assert.rejects(capabilities.resetDeskInstallation(), /Open this Desk directly/);
});

test('cancelled Desk reset leaves the installation and storage untouched', async() => {
    const {capabilities,calls,setConfirmation} = fixture();
    setConfirmation(false);
    assert.deepEqual(await capabilities.resetDeskInstallation(), {status:'cancelled'});
    assert.equal(calls.closed, undefined);
    assert.equal(calls.resetDatabase, undefined);
    assert.equal(calls.reload, undefined);
});

test('a non-owner view cannot read or update the Runtime Owner Policy state', async() => {
    const {capabilities,calls,setLifecycle} = fixture({embedded:true});
    setLifecycle({status:'another-runtime-owner'});
    assert.throws(() => capabilities.mountPolicyEditor({container:{}, document:{}, operationNotes:{}}), /Runtime Owner is unavailable/);
    await assert.rejects(capabilities.saveLocalPolicy({context:{}, expectedPolicy:[], operationCodes:[]}), /Runtime Owner is unavailable/);
    assert.equal(calls.policyReads, 0);
    assert.equal(calls.policies.length, 0);
});
