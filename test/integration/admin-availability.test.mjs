import test from 'node:test';
import assert from 'node:assert/strict';
import {getAdminAvailability} from '../../web/admin-availability.mjs';

/** @param {'initializing'|'available'|'initialization-failed'|'another-runtime-owner'|'unavailable'} status
 * @param {Partial<{actionsReady:boolean;standalone:boolean}>} [overrides] */
const lifecycle = (status, overrides = {}) => getAdminAvailability({lifecycle:status, actionsReady:true,
    standalone:true, ...overrides});

test('administrative capabilities stay unavailable before initialization and after startup failures', () => {
    for (const status of /** @type {const} */ (['initializing', 'initialization-failed', 'another-runtime-owner', 'unavailable'])) {
        const state = lifecycle(status);
        for (const action of Object.values(state)) assert.equal(action.available, false, `${status} action unavailable`);
    }
});

test('standalone owner may approve Gate trust and save Policy', () => {
    const state = lifecycle('available');
    assert.equal(state.trust.available, true);
    assert.equal(state.policy.available, true);
    assert.equal('reset' in state,false);
});

test('embedded execution does not offer administration', () => {
    const state = lifecycle('available', {standalone:false});
    assert.equal(state.trust.available, false);
    assert.equal(state.policy.available, false);
    assert.equal('reset' in state,false);
});
