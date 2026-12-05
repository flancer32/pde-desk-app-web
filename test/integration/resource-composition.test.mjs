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

test('execution Resource composition does not require or mount presentation',()=>{
    const executionResource={adapters:[],defaultExposition:[]};
    assert.equal(validateResourceComposition(executionResource,{presentationRequired:false}),true);
    assert.throws(()=>validateResourceComposition(executionResource,{presentationRequired:true}),/presentation\.mount/);
});

test('optional Resource document lifecycle accepts stateless applications and validates hooks',()=>{
    assert.equal(validateResourceComposition(emptyResource,{presentationRequired:false}),true);
    assert.equal(validateResourceComposition({...emptyResource,resourceLifecycle:{start(){return {close(){}}}}},{presentationRequired:false}),true);
    assert.throws(()=>validateResourceComposition({...emptyResource,resourceLifecycle:{}},{presentationRequired:false}),/document lifecycle/);
});

test('Desk starts the optional Resource lifecycle before PDE Runtime connection and embedded return',async()=>{
    const source=await fs.readFile(new URL('../../web/desk.mjs',import.meta.url),'utf8');
    const startup=source.slice(source.indexOf('async function startDesk()'));
    const hook=startup.indexOf('resourceLifecycle.start('),runtime=startup.indexOf('deskComponents.connectRuntime('),embeddedReturn=startup.indexOf('if(!standalone)');
    assert.ok(hook>=0&&runtime>=0&&embeddedReturn>=0);
    assert.ok(hook<runtime&&hook<embeddedReturn);
    assert.match(startup,/lifecycle\.acquire\(\(\)=>resourceApplication\.resourceLifecycle\.start/);
});

test('Desk installs bootstrap before initialization and responds as soon as Core identity is available', async() => {
    const source = await fs.readFile(new URL('../../web/desk.mjs', import.meta.url), 'utf8');
    const startup = source.slice(source.indexOf('async function startDesk()'));
    assert.ok(source.indexOf('createDeskBootstrapResponder(') < source.indexOf('async function startDesk()'));
    const runtimeIndex=startup.indexOf('deskComponents.connectRuntime('), identityIndex=startup.indexOf('bootstrapResponder.runtimeReady(application.desk.deskId)'), mountIndex=startup.indexOf('presentation.mount(');
    assert.ok(runtimeIndex>=0&&identityIndex>=0&&mountIndex>=0);
    assert.ok(runtimeIndex < mountIndex);
    assert.ok(identityIndex < mountIndex);
    assert.match(startup,/container\.get\('Pde_Desk_Web_Browser_deskComponents__createDeskComponents\$'\)/,
        'Desk resolves the composed browser components through the TeqFW DI container');
    assert.match(startup,/const mountPdePages = .*deskComponents\.mountPdePages\(\{\.\.\.options,templateRoot:templateRoot\.cloneNode\(true\)\}\)/,
        'the common page template root is injected through the TeqFW-composed presenter');
    assert.match(startup,/presentation\.mount\(\{document, container:mount, capabilities, mountPdePages,/,
        'the Resource presenter receives the shared mount function as a composition dependency');
    assert.match(startup,/window\.parent\s*===\s*window/,'Desk distinguishes standalone presentation from embedded execution');
    assert.doesNotMatch(startup,/bootstrapResponder\.presentationReady|bootstrapResponder\.fail/);
    assert.doesNotMatch(source, /announceAvailability|pde\.desk\.available/);
});
