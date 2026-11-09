import test from 'node:test';
import assert from 'node:assert/strict';
import Container from '@teqfw/di';
import {createWire} from '../Runtime.mjs';

test('DI resolves browser application composition and creates a Desk Core runtime', async()=>{
    const container = new Container({namespaces:[
        {prefix:'Pde_Desk_Web_', target:new URL('../../src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Web_Browser_', target:new URL('../../web/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Core_', target:new URL('../../../pde-desk-core/src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Wire_', target:new URL('../../node_modules/@flancer32/pde-wire/src/', import.meta.url).href, defaultExt:'.mjs'},
    ]});
    container.enableTestMode();
    const wire=createWire({crypto:globalThis.crypto}), identity={...await wire.createIdentity(),deskId:'desk-test'};
    let attachedDesk;
    container.register('Pde_Desk_Web_Browser_storage__openInstallation', async()=>({identity, state:null, save:async()=>{}, close(){}}));
    container.register('Pde_Desk_Web_Browser_attachment__installOfficeBridge', ({desk})=>{
        attachedDesk = desk;
        return {announceAvailability(){}, close(){}};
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
    const container=new Container({namespaces:[
        {prefix:'Pde_Desk_Web_',target:new URL('../../src/',import.meta.url).href,defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Web_Browser_',target:new URL('../../web/',import.meta.url).href,defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Core_',target:new URL('../../../pde-desk-core/src/',import.meta.url).href,defaultExt:'.mjs'},
        {prefix:'Pde_Wire_',target:new URL('../../node_modules/@flancer32/pde-wire/src/',import.meta.url).href,defaultExt:'.mjs'},
    ]});container.enableTestMode();
    let storageOpened=false;
    container.register('Pde_Desk_Web_Browser_storage__openInstallation',async()=>{storageOpened=true;});
    const application=await container.get('Pde_Desk_Web_Application$');
    await assert.rejects(application.start({windowObject:{navigator:{locks:null}}}),/ownership unavailable/);
    assert.equal(storageOpened,false);
});
