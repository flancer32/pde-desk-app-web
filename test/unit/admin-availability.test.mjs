import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {applyAdminAvailability, getAdminAvailability} from '../../web/admin-availability.mjs';

/** @param {'initializing'|'available'|'initialization-failed'|'another-runtime-owner'|'unavailable'} status
 * @param {Partial<{actionsReady:boolean;standalone:boolean;presentationEligible:boolean}>} [overrides] */
const lifecycle = (status, overrides = {}) => getAdminAvailability({lifecycle:status, actionsReady:true,
    standalone:true, presentationEligible:false, ...overrides});

test('administrative actions stay unavailable before handlers are installed and after startup failures', () => {
    for (const [status, actionsReady] of /** @type {const} */ ([['initializing', false], ['initialization-failed', false],
        ['another-runtime-owner', false], ['available', false]])) {
        const state = getAdminAvailability({lifecycle:status, actionsReady, standalone:true, presentationEligible:true});
        for (const action of Object.values(state)) assert.equal(action.available, false, `${status} action unavailable`);
    }
});

test('standalone Runtime Owner can use Gate Trust and Policy, but cannot reset Presentation', () => {
    const state = lifecycle('available');
    assert.equal(state.trust.available, true);
    assert.equal(state.policy.available, true);
    assert.equal(state.reset.available, false);
    assert.match(state.reset.reason, /eligible Office channel/);
});

test('embedded Runtime Owner can reset only with an eligible Presentation context', () => {
    const eligible = lifecycle('available', {standalone:false, presentationEligible:true});
    assert.equal(eligible.trust.available, false);
    assert.equal(eligible.policy.available, false);
    assert.equal(eligible.reset.available, true);

    const ineligible = lifecycle('available', {standalone:false, presentationEligible:false});
    for (const action of Object.values(ineligible)) assert.equal(action.available, false);
    assert.match(ineligible.reset.reason, /eligible Office channel/);
});

test('unavailable explanations remain adjacent accessible text for their controls', () => {
    const controls = Object.fromEntries(['trust', 'policy', 'reset'].flatMap(action => [
        [action, {disabled:true}], [action === 'trust' ? 'trustReason' : action === 'policy' ? 'policyReason' : 'resetReason',
            {textContent:'Desk initialization has not completed.', hidden:false}],
    ]));
    const availability = lifecycle('available', {standalone:false, presentationEligible:true});
    applyAdminAvailability(controls, availability);
    assert.equal(controls.trust.disabled, true);
    assert.equal(controls.trustReason.textContent, 'Open this Desk directly to approve Gate trust.');
    assert.equal(controls.trustReason.hidden, false);
    assert.equal(controls.policy.disabled, true);
    assert.equal(controls.policyReason.textContent, 'Open this Desk directly to administer local Policies.');
    assert.equal(controls.reset.disabled, false);
    assert.equal(controls.resetReason.hidden, true);
});

test('initial HTML disables all administrative actions and links each to an explanation', async() => {
    const html = await readFile(new URL('../../tmpl/web/index.html', import.meta.url), 'utf8');
    for (const [id, explanation] of [['trust-gate', 'trust-gate-availability'], ['policy', 'policy-availability'],
        ['renew-presentation', 'renew-presentation-availability']]) {
        const button = html.match(new RegExp(`<button id="${id}"[^>]*>`))?.[0] ?? '';
        assert.match(button, /\bdisabled\b/, `${id} starts disabled`);
        assert.match(button, new RegExp(`aria-describedby="${explanation}"`));
        assert.match(html, new RegExp(`<p id="${explanation}">Desk initialization has not completed\\.<\\/p>`));
    }
});
