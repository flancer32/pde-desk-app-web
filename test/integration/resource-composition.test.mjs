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
test('Resource composition preserves long dotted case-sensitive Operation codes',()=>{
    const code='svc.GetUser.'+'x'.repeat(1100);
    assert.equal(validateResourceComposition({...emptyResource,adapters:[{operations:[{...operation,code}]}],defaultExposition:[code]}),true);
});
test('Resource composition rejects ill-formed UTF-16 Operation codes',()=>{
    assert.throws(()=>validateResourceComposition({...emptyResource,adapters:[{operations:[{...operation,code:'svc.\ud800'}]}]}),/invalid or duplicate Operation/);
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

test('embedded Desk documents start the optional Resource lifecycle independently of standalone Resource pages',async()=>{
    const source=await fs.readFile(new URL('../../web/desk.mjs',import.meta.url),'utf8');
    const startup=source.slice(source.indexOf('async function startDesk()'));
    const hook=startup.indexOf('resourceLifecycle.start('),runtime=startup.indexOf('const client=await connectRuntime('),embeddedReturn=startup.indexOf('if(!standalone)');
    assert.ok(hook>=0&&runtime>=0&&embeddedReturn>=0);
    assert.ok(hook<runtime&&hook<embeddedReturn);
    assert.match(startup,/if\(!standalone&&resourceApplication\.resourceLifecycle\)/);
    const resourceEntry=await fs.readFile(new URL('../../web/resource-entry.mjs',import.meta.url),'utf8');
    assert.match(resourceEntry,/import\('\/own\/application\.mjs'\)/);
    assert.doesNotMatch(resourceEntry,/desk-entry|connectRuntime|SharedWorker|readLocalInstallation/,
        'Resource pages do not load or connect to PDE Runtime');
    assert.match(resourceEntry,/createDocumentLifecycle\(window/,
        'standalone Resource pages own their document lifecycle');
    assert.match(resourceEntry,/lifecycle\.acquire\(\(\) => resourceLifecycle\.start\(/,
        'late Resource lifecycle acquisitions are retired when the document ends');
    assert.match(resourceEntry,/onBfcacheRestore:\(\) => window\.location\.reload\(\)/,
        'a Resource restored after its lifecycle retired reloads before use');
    const mountHook=resourceEntry.indexOf('await lifecycle.acquire(() => presentation.mount('),
        beforeMount=resourceEntry.indexOf('if (!lifecycle.retired) {'),afterMount=resourceEntry.indexOf('if (!lifecycle.retired) {',mountHook);
    assert.ok(mountHook>0&&beforeMount>resourceEntry.indexOf('resourceLifecycle.start(')&&beforeMount<mountHook&&
        afterMount>mountHook&&afterMount<resourceEntry.indexOf('container.hidden = false;',mountHook),
    'a late asynchronous Resource mount is retired and cannot reveal the view after pagehide');
});

test('Desk installs bootstrap before initialization and responds as soon as Core identity is available', async() => {
    const source = await fs.readFile(new URL('../../web/desk.mjs', import.meta.url), 'utf8');
    const startup = source.slice(source.indexOf('async function startDesk()'));
    assert.ok(source.indexOf('createDeskBootstrapResponder(') < source.indexOf('async function startDesk()'));
    const runtimeIndex=startup.indexOf('const client=await connectRuntime('), identityIndex=startup.indexOf('bootstrapResponder.runtimeReady(application.desk.deskId)'), mountIndex=startup.indexOf('deskComponents.mountPdePages(');
    assert.ok(runtimeIndex>=0&&identityIndex>=0&&mountIndex>=0);
    assert.ok(runtimeIndex < mountIndex);
    assert.ok(identityIndex < mountIndex);
    assert.match(startup,/container\.get\('Pde_Desk_Web_Browser_deskComponents__createDeskComponents\$'\)/,
        'Desk resolves the composed browser components through the TeqFW DI container');
    assert.match(startup,/templateRoot:templateRoot\.cloneNode\(true\)/,
        'the shared PDE page template is supplied to the common presenter');
    assert.doesNotMatch(startup,/presentation\.mount\(/,
        'the PDE shell does not mount the Resource UI');
    assert.match(startup,/window\.parent\s*===\s*window/,'Desk distinguishes standalone presentation from embedded execution');
    assert.doesNotMatch(startup,/bootstrapResponder\.presentationReady|bootstrapResponder\.fail/);
    assert.doesNotMatch(source, /announceAvailability|pde\.desk\.available/);
});
