import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskCapabilities} from '../../web/capabilities.mjs';

function fixture({embedded = false} = {}) {
    const calls = {gate:[], policies:[], reset:0, settings:null, confirmations:[]};
    let confirmation = true;
    const windowObject = {parent:null, crypto:{subtle:{digest:async() => new Uint8Array(32)}},
        confirm:message => {calls.confirmations.push(message); return confirmation;}};
    windowObject.parent = embedded ? {} : windowObject;
    const desk = {deskId:'desk-id', publicJwk:{kty:'OKP', crv:'Ed25519', x:'public'},
        snapshot:() => ({attachments:[], gates:[], accesses:[]}),
        trustGate:async key => {calls.gate.push(key); return 'gate-id';},
        setPolicy:async(context, codes) => {calls.policies.push({context,codes});}};
    const presentationWindow = {documentToken:embedded ? {} : null, renewChannel:() => {calls.reset++; return true;}};
    const state = {mounted:false, mounting:false};
    const presentation = {settings:input => {calls.settings = input; input.container.append(input.document.createElement('form'));}};
    const capabilities = createDeskCapabilities({getLifecycle:() => ({status:'available'}), getApplication:() => ({desk}),
        getAdapters:() => [{operations:[{code:'call', definition:{document:{description:'Call', inputSchema:{type:'object'}}}}]}],
        getPresentationWindow:() => presentationWindow, trustedOfficeOrigins:['https://office.example'], windowObject,
        presentation, getPresentation:() => ({settingsReady() {calls.settingsReady = true;}}), settingsState:state});
    return {capabilities,calls,windowObject,setConfirmation:value => {confirmation = value;}};
}

test('Resource receives only the bounded infrastructure capability surface', async() => {
    const {capabilities,calls,setConfirmation} = fixture();
    assert.deepEqual(Object.keys(capabilities).sort(), ['approveGateKey','getAdminAvailability','mountResourceSettings',
        'readLocalInstallation','requestOfficeAttachmentApproval','resetPresentationChannel','saveLocalPolicy'].sort());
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
    assert.deepEqual(await capabilities.saveLocalPolicy({context:{consumer:'consumer-id'}, operationCodes:['call']}), {status:'saved'});
    assert.deepEqual(calls.policies, [{context:{consumer:'consumer-id'}, codes:['call']}]);
    assert.equal(capabilities.resetPresentationChannel(), false, 'standalone documents cannot reset a presentation channel');
    const container = {children:[], replaceChildren(...children) {this.children = children;}, append(child) {this.children.push(child);}};
    const document = {createElement:tag => ({tag})};
    assert.equal(capabilities.mountResourceSettings({container, document}), 'mounted');
    assert.deepEqual(calls.settings.operations.map(item => item.code), ['call']);
    assert.deepEqual(Object.keys(calls.settings).sort(), ['container','document','operations','observations'].sort());
});

test('embedded owner gets only eligible Presentation reset and no local administration', async() => {
    const {capabilities,calls} = fixture({embedded:true});
    const availability = capabilities.getAdminAvailability();
    assert.equal(availability.trust.available, false);
    assert.equal(availability.policy.available, false);
    assert.equal(availability.reset.available, true);
    await assert.rejects(capabilities.approveGateKey({publicJwk:{}, confirmed:true}), /Open this Desk directly/);
    await assert.rejects(capabilities.saveLocalPolicy({context:{}, operationCodes:[]}), /Open this Desk directly/);
    assert.equal(capabilities.resetPresentationChannel(), true);
    assert.equal(calls.reset, 1);
});
