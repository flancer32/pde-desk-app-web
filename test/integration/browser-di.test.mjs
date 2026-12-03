import test from 'node:test';
import assert from 'node:assert/strict';
import {createContainer} from '../Runtime.mjs';
import {readLocalDiagnostics} from '../../web/diagnostics.mjs';

test('production browser namespace resolves the actual Desk Web components', async()=>{
    const container = createContainer();

    const createDeskRouter = await container.get('Pde_Desk_Web_Browser_router__createDeskRouter');
    const createDeskBootstrapResponder = await container.get('Pde_Desk_Web_Browser_bootstrap__createDeskBootstrapResponder');
    const routes = await container.get('Pde_Desk_Web_Browser_router__deskRoutes');
    const openInstallation = await container.get('Pde_Desk_Web_Browser_storage__openInstallation');
    const installOfficeBridge = await container.get('Pde_Desk_Web_Browser_attachment__installOfficeBridge');
    const createDeskApplication = await container.get('Pde_Desk_Web_Browser_Application__createDeskApplication');
    const application = await container.get('Pde_Desk_Web_Application$');

    assert.equal(typeof createDeskRouter, 'function');
    assert.equal(typeof createDeskBootstrapResponder, 'function');
    assert.deepEqual(routes, ['/pde/connect', '/pde/monitor', '/pde/settings', '/pde/dashboard', '/pde/about']);
    assert.equal(typeof openInstallation, 'function');
    assert.equal(typeof installOfficeBridge, 'function');
    assert.equal(typeof createDeskApplication, 'function');
    assert.equal(typeof application.start, 'function');
});

test('host DI composes the safe local diagnostics Writer for TeqFW Log',async()=>{
    const container=createContainer();
    const provider=await container.get('TeqFw_Log_Provider$');
    provider.policy.setRules({'*':'info'});
    provider.forSource('Pde_Desk_Web_Document').info('Document runtime connected',{stage:'document.runtime',outcome:'connected',
        view:'standalone',token:'secret-token'});
    const record=readLocalDiagnostics().records.findLast(item=>item.component==='document'&&item.stage==='document.runtime');
    assert.ok(record);
    assert.equal(record.view,'standalone');
    assert.equal('token' in record,false);
    assert.equal(provider.writer.constructor.name,'Writer');
});
