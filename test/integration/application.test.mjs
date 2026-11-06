import test from 'node:test';
import assert from 'node:assert/strict';
import Container from '@teqfw/di';

test('DI resolves browser application composition and creates a Desk Core runtime', async()=>{
    const container = new Container({namespaces:[
        {prefix:'Pde_Desk_Web_', target:new URL('../../src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Web_Browser_', target:new URL('../../web/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Core_', target:new URL('../../node_modules/@flancer32/pde-desk-core/src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Wire_', target:new URL('../../node_modules/@flancer32/pde-wire/src/', import.meta.url).href, defaultExt:'.mjs'},
    ]});
    container.enableTestMode();
    const identity = {deskId:'desk-test', privateKey:{}, publicJwk:{kty:'OKP', crv:'Ed25519', x:'public'}};
    let attachedDesk;
    container.register('Pde_Desk_Web_Browser_Storage__openInstallation', async()=>({identity, state:null, save:async()=>{}, close(){}}));
    container.register('Pde_Desk_Web_Browser_Attachment__installOfficeBridge', ({desk})=>{
        attachedDesk = desk;
        return {announceAvailability(){}, close(){}};
    });

    const application = await container.get('Pde_Desk_Web_Application$');
    const runtime = await application.start({adapters:[], windowObject:{}, cryptoObject:globalThis.crypto});
    assert.equal(runtime.desk, attachedDesk);
    assert.equal(typeof runtime.desk.receive, 'function');
    assert.equal(typeof runtime.announceAvailability, 'function');
    runtime.close();
});
