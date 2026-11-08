import test from 'node:test';
import assert from 'node:assert/strict';
import Container from '@teqfw/di';

test('production browser namespace resolves the actual Desk Web components', async()=>{
    const container = new Container({namespaces:[
        {prefix:'Pde_Desk_Web_', target:new URL('../../src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Web_Browser_', target:new URL('../../web/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Desk_Core_', target:new URL('../../node_modules/@flancer32/pde-desk-core/src/', import.meta.url).href, defaultExt:'.mjs'},
        {prefix:'Pde_Wire_', target:new URL('../../node_modules/@flancer32/pde-wire/src/', import.meta.url).href, defaultExt:'.mjs'},
    ]});

    const createDeskRouter = await container.get('Pde_Desk_Web_Browser_router__createDeskRouter');
    const connectPresentationWindow = await container.get('Pde_Desk_Web_Browser_presentation__connectPresentationWindow');
    const routes = await container.get('Pde_Desk_Web_Browser_router__deskRoutes');
    const openInstallation = await container.get('Pde_Desk_Web_Browser_storage__openInstallation');
    const installOfficeBridge = await container.get('Pde_Desk_Web_Browser_attachment__installOfficeBridge');
    const createDeskApplication = await container.get('Pde_Desk_Web_Browser_Application__createDeskApplication');
    const application = await container.get('Pde_Desk_Web_Application$');

    assert.equal(typeof createDeskRouter, 'function');
    assert.equal(typeof connectPresentationWindow, 'function');
    assert.deepEqual(routes, ['/connect', '/monitor', '/settings', '/dashboard', '/about']);
    assert.equal(typeof openInstallation, 'function');
    assert.equal(typeof installOfficeBridge, 'function');
    assert.equal(typeof createDeskApplication, 'function');
    assert.equal(typeof application.start, 'function');
});
