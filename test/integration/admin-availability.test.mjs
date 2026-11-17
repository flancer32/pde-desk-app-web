import test from 'node:test';
import assert from 'node:assert/strict';
import {getAdminAvailability} from '../../web/admin-availability.mjs';

/** @param {'initializing'|'available'|'initialization-failed'|'another-runtime-owner'|'unavailable'} status
 * @param {Partial<{actionsReady:boolean;standalone:boolean;presentationEligible:boolean}>} [overrides] */
const lifecycle = (status, overrides = {}) => getAdminAvailability({lifecycle:status, actionsReady:true,
    standalone:true, presentationEligible:false, ...overrides});

test('administrative capabilities stay unavailable before initialization and after startup failures', () => {
    for (const status of /** @type {const} */ (['initializing', 'initialization-failed', 'another-runtime-owner', 'unavailable'])) {
        const state = lifecycle(status);
        for (const action of Object.values(state)) assert.equal(action.available, false, `${status} action unavailable`);
    }
});

test('standalone owner may approve Gate trust and save Policy but cannot reset Presentation', () => {
    const state = lifecycle('available');
    assert.equal(state.trust.available, true);
    assert.equal(state.policy.available, true);
    assert.equal(state.reset.available, false);
    assert.match(state.reset.reason, /eligible Office channel/);
});

test('embedded owner may edit Policy and reset only an eligible Presentation channel', () => {
    const eligible = lifecycle('available', {standalone:false, presentationEligible:true});
    assert.equal(eligible.trust.available, false);
    assert.equal(eligible.policy.available, true);
    assert.equal(eligible.reset.available, true);
    const ineligible = lifecycle('available', {standalone:false, presentationEligible:false});
    assert.equal(ineligible.trust.available, false);
    assert.equal(ineligible.policy.available, true);
    assert.equal(ineligible.reset.available, false);
});
