import test from 'node:test';
import assert from 'node:assert/strict';
import {requireCommandAuthority, requireConnectedClient} from '../../web/runtime-command-admission.mjs';

test('Runtime commands require the requesting client identity and port to be connected', () => {
    const port = /** @type {any} */ ({});
    const clients = new Map([['connected-view', {port,standalone:true}]]);
    assert.equal(requireConnectedClient(clients, 'connected-view', port), clients.get('connected-view'));
    assert.throws(() => requireConnectedClient(clients, null, /** @type {any} */ ({})), /Desk Runtime client is not connected/);
    assert.throws(() => requireConnectedClient(clients, 'other-view', /** @type {any} */ ({})), /Desk Runtime client is not connected/);
    assert.throws(() => requireConnectedClient(clients, 'connected-view', /** @type {any} */ ({})), /Desk Runtime client is not connected/);
});

test('confirmed standalone owner commands require current document admission and confirmation', () => {
    const embedded = {standalone:false,trustedPresentation:true};
    const standalone = {standalone:true};
    for (const action of ['approveGateKey', 'removeGateTrust', 'resetDeskInstallation','saveDefaultExposition']) {
        assert.throws(() => requireCommandAuthority(embedded, action, {confirmed:true}), /standalone Desk document/);
        assert.throws(() => requireCommandAuthority(standalone, action, {confirmed:false}), /Person confirmation/);
        assert.doesNotThrow(() => requireCommandAuthority(standalone, action, {confirmed:true}));
    }
    assert.throws(() => requireCommandAuthority(embedded, 'removeOfficeAttachment', {confirmed:true,relationshipRevision:1}), /standalone Desk document/);
    assert.throws(() => requireCommandAuthority(standalone, 'removeOfficeAttachment', {confirmed:false}), /Person confirmation/);
    assert.doesNotThrow(() => requireCommandAuthority(standalone, 'removeOfficeAttachment', {confirmed:true,relationshipRevision:1}));
    assert.doesNotThrow(() => requireCommandAuthority(embedded, 'readLocalInstallation', {}));
});
