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

test('Desk validates composition before creating the Runtime composition root and announces after listener setup and local readiness', async() => {
    const source = await fs.readFile(new URL('../../web/desk.mjs', import.meta.url), 'utf8');
    const startup = source.slice(source.indexOf('async function startDesk()'));
    assert.ok(startup.indexOf('validateResourceComposition(resourceApplication)') < startup.indexOf('new Container('));
    assert.ok(startup.indexOf('new Container(') < startup.indexOf('composition.start('));
    assert.ok(startup.indexOf('connectPresentationWindow({') < startup.indexOf('readiness.mountComplete()'));
    assert.match(startup, /createReadinessGate\(\(\)\s*=>\s*\{[\s\S]*?application\.announceAvailability\(\);[\s\S]*?window\.__pdeDeskReady/);
});
