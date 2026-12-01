import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {validateResourceComposition} from '../../web/resource-composition.mjs';

const emptyResource = {adapters:[], defaultExposition:[], presentation:{mount(){}}};
const operation = {code:'read', definition:{format:'urn:pde:definition:json-schema:1',
    document:{description:'Read local state', inputSchema:{type:'object'}}}, execute(){}};

test('Resource composition accepts an intentionally empty Operation catalog', () => {
    assert.equal(validateResourceComposition(emptyResource), true);
});

test('Resource composition requires its full contract and rejects malformed or duplicate Operations', () => {
    assert.throws(() => validateResourceComposition({adapters:[], defaultExposition:[], presentation:{mount(){},}, missingResourceComposition:true}), /Missing Resource composition/);
    assert.throws(() => validateResourceComposition({adapters:[], defaultExposition:[]}), /presentation\.mount/);
    assert.throws(() => validateResourceComposition({adapters:[{}], defaultExposition:[], presentation:{mount(){}}}), /invalid adapter/);
    assert.throws(() => validateResourceComposition({adapters:[{operations:[operation, operation]}], defaultExposition:[], presentation:{mount(){}}}), /invalid or duplicate Operation/);
    assert.throws(() => validateResourceComposition({adapters:[{operations:[operation]}], defaultExposition:['missing'], presentation:{mount(){}}}), /invalid Default Exposition/);
});

test('Desk installs parent readiness early and responds only after Runtime and Presentation initialization', async() => {
    const source = await fs.readFile(new URL('../../web/desk.mjs', import.meta.url), 'utf8');
    const startup = source.slice(source.indexOf('async function startDesk()'));
    assert.ok(startup.indexOf('validateResourceComposition(resourceApplication)') < startup.indexOf('new Container('));
    assert.ok(startup.indexOf('connectDeskRuntime(') < startup.indexOf('presentation.mount('));
    assert.ok(source.indexOf('createDeskReadinessResponder(') < source.indexOf('async function startDesk()'));
    assert.ok(startup.indexOf('readinessResponder.runtimeReady()') < startup.indexOf('presentation.mount('));
    assert.ok(startup.indexOf('connectPresentationWindow({') < startup.indexOf('presentationListenerReady = true'));
    assert.match(startup, /presentationListenerReady&&resourcePresentationReady&&resourceMountComplete\)readinessResponder\.presentationReady\(\)/);
    assert.doesNotMatch(source, /announceAvailability|pde\.desk\.available/);
});
