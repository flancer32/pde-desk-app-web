import test from 'node:test';
import assert from 'node:assert/strict';
import {requireConnectedClient} from '../../web/runtime-command-admission.mjs';

test('Runtime commands require the requesting client identity and port to be connected', () => {
    const port = /** @type {any} */ ({});
    const clients = new Map([['connected-view', {port}]]);
    assert.equal(requireConnectedClient(clients, 'connected-view', port), clients.get('connected-view'));
    assert.throws(() => requireConnectedClient(clients, null, /** @type {any} */ ({})), /Desk Runtime client is not connected/);
    assert.throws(() => requireConnectedClient(clients, 'other-view', /** @type {any} */ ({})), /Desk Runtime client is not connected/);
    assert.throws(() => requireConnectedClient(clients, 'connected-view', /** @type {any} */ ({})), /Desk Runtime client is not connected/);
});
