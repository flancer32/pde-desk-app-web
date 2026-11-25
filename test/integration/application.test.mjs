import test from 'node:test';
import assert from 'node:assert/strict';
import {createContainer,createWire} from '../Runtime.mjs';

test('DI resolves browser application composition and creates a Desk Core runtime', async()=>{
    const container = createContainer();
    container.enableTestMode();
    const wire=createWire({crypto:globalThis.crypto}), identity={...await wire.createIdentity(),deskId:crypto.randomUUID()};
    let attachedDesk;
    container.register('Pde_Desk_Web_Browser_storage__openInstallation', async()=>({identity, state:null, save:async()=>{}, close(){}}));
    container.register('Pde_Desk_Web_Browser_attachment__installOfficeBridge', ({desk})=>{
        attachedDesk = desk;
        return {announceAvailability(){}, sendPolicySnapshot(){}, close(){}};
    });

    const application = await container.get('Pde_Desk_Web_Application$');
    const lockManager={request(name,options,callback){assert.equal(name,'pde-desk-v3:installation');assert.equal(options.ifAvailable,true);return callback({name});}};
    const runtime = await application.start({adapters:[], windowObject:{navigator:{locks:lockManager}}, cryptoObject:globalThis.crypto});
    assert.equal(runtime.desk, attachedDesk);
    assert.equal(typeof runtime.desk.receive, 'function');
    assert.equal(typeof runtime.announceAvailability, 'function');
    runtime.close();
});

test('Desk refuses to open IndexedDB when exclusive installation ownership is unavailable',async()=>{
    const container=createContainer();container.enableTestMode();
    let storageOpened=false;
    container.register('Pde_Desk_Web_Browser_storage__openInstallation',async()=>{storageOpened=true;});
    const application=await container.get('Pde_Desk_Web_Application$');
    await assert.rejects(application.start({windowObject:{navigator:{locks:null}}}),/ownership unavailable/);
    assert.equal(storageOpened,false);
});

test('Desk classifies a held installation lock before opening storage or Core',async()=>{
    const container=createContainer();container.enableTestMode();
    let storageOpened=false, coreCreated=false;
    container.register('Pde_Desk_Web_Browser_storage__openInstallation',async()=>{storageOpened=true;});
    container.register('Pde_Desk_Core_Desk__createDesk',()=>{coreCreated=true;return {};});
    const application=await container.get('Pde_Desk_Web_Application$');
    const lockManager={request(/** @type {string} */ name, /** @type {any} */ options, /** @type {(lock:any)=>any} */ callback){
        assert.equal(name,'pde-desk-v3:installation');assert.equal(options.ifAvailable,true);
        return callback(null);
    }};
    await assert.rejects(application.start({windowObject:{navigator:{locks:lockManager}}}),error=>{
        assert.equal((/** @type {Error & {code?:string}} */ (error)).code,'DESK_ALREADY_RUNNING');
        return true;
    });
    assert.equal(storageOpened,false);
    assert.equal(coreCreated,false);
});

test('unrelated installation lock failures are not classified as duplicate owners',async()=>{
    const container=createContainer();container.enableTestMode();
    container.register('Pde_Desk_Web_Browser_storage__openInstallation',async()=>{});
    const application=await container.get('Pde_Desk_Web_Application$');
    const failure=Error('Web Locks request failed');
    const lockManager={request(){return Promise.reject(failure);}};
    await assert.rejects(application.start({windowObject:{navigator:{locks:lockManager}}}),error=>{
        assert.equal(error,failure);
        assert.notEqual((/** @type {Error & {code?:string}} */ (error)).code,'DESK_ALREADY_RUNNING');
        return true;
    });
});
