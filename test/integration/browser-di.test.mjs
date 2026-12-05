import test from 'node:test';
import assert from 'node:assert/strict';
import {createContainer} from '../Runtime.mjs';
import {readLocalDiagnostics} from '../../web/diagnostics.mjs';
import {createDeskBootstrapResponder} from '../../web/bootstrap.mjs';

test('production browser namespace resolves the actual Desk Web components', async()=>{
    const container = createContainer();

    const createDeskRouter = await container.get('Pde_Desk_Web_Browser_router__createDeskRouter');
    const createDeskBootstrapResponder = await container.get('Pde_Desk_Web_Browser_bootstrap__createDeskBootstrapResponder');
    const routes = await container.get('Pde_Desk_Web_Browser_router__deskRoutes');
    const openInstallation = await container.get('Pde_Desk_Web_Browser_storage__openInstallation');
    const installOfficeBridge = await container.get('Pde_Desk_Web_Browser_attachment__installOfficeBridge');
    const createDeskApplication = await container.get('Pde_Desk_Web_Browser_Application__createDeskApplication');
    const mountPdePages = await container.get('Pde_Desk_Web_Browser_pdePages__mountPdePages');
    const createDeskCapabilities = await container.get('Pde_Desk_Web_Browser_capabilities__createDeskCapabilities');
    const createDashboardReader = await container.get('Pde_Desk_Web_Browser_dashboard__createDashboardReader');
    const connectDeskRuntime = await container.get('Pde_Desk_Web_Browser_runtimeClient__connectDeskRuntime');
    const getAdminAvailability = await container.get('Pde_Desk_Web_Browser_adminAvailability__getAdminAvailability');
    const mountPolicyEditor = await container.get('Pde_Desk_Web_Browser_policyEditor__mountPolicyEditor');
    const mountDeskDiagnostics = await container.get('Pde_Desk_Web_Browser_diagnosticsView__mountDeskDiagnostics');
    const renderResourceSettingsMount = await container.get('Pde_Desk_Web_Browser_resourceSettingsMount__renderResourceSettingsMount');
    const resolveOfficeContext = await container.get('Pde_Desk_Web_Browser_officeContext__resolveOfficeContext');
    const application = await container.get('Pde_Desk_Web_Application$');
    const deskComponents = await container.get('Pde_Desk_Web_Browser_deskComponents__createDeskComponents$');

    assert.equal(typeof createDeskRouter, 'function');
    assert.equal(typeof createDeskBootstrapResponder, 'function');
    assert.deepEqual(routes, ['/pde/connect', '/pde/monitor', '/pde/settings', '/pde/dashboard', '/pde/about']);
    assert.equal(typeof openInstallation, 'function');
    assert.equal(typeof installOfficeBridge, 'function');
    assert.equal(typeof createDeskApplication, 'function');
    assert.equal(typeof mountPdePages, 'function');
    assert.equal(typeof createDeskCapabilities, 'function');
    assert.equal(typeof createDashboardReader, 'function');
    assert.equal(typeof connectDeskRuntime, 'function');
    assert.equal(typeof getAdminAvailability, 'function');
    assert.equal(typeof mountPolicyEditor, 'function');
    assert.equal(typeof mountDeskDiagnostics, 'function');
    assert.equal(typeof renderResourceSettingsMount, 'function');
    assert.equal(typeof resolveOfficeContext, 'function');
    assert.equal(typeof application.start, 'function');
    assert.equal(typeof deskComponents.createCapabilities, 'function');
    assert.equal(typeof deskComponents.connectRuntime, 'function');
    assert.equal(typeof deskComponents.mountPdePages, 'function');
    assert.equal(typeof deskComponents.createDeskRouter, 'function');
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

test('Desk bootstrap application events flow through TeqFW Log into the closed local collection',async()=>{
    const container=createContainer(),provider=await container.get('TeqFw_Log_Provider$');
    provider.policy.setRules({'*':'info'});
    const listeners=new Map();
    /** @type {any[]} */ const sent=[];
    const parent={postMessage(/** @type {any} */ data,/** @type {string} */ origin){sent.push({data,origin});}};
    const windowObject={parent,addEventListener(/** @type {string} */ name,/** @type {any} */ listener){listeners.set(name,listener);},
        removeEventListener(/** @type {string} */ name){listeners.delete(name);}};
    const responder=createDeskBootstrapResponder({windowObject,trustedOfficeOrigins:['https://office.example'],
        logger:provider.forSource('Pde_Desk_Web_Document')});
    listeners.get('message')?.({source:parent,origin:'https://office.example',ports:[],data:{
        type:'pde.desk.bootstrap.request',v:1,request:Buffer.alloc(32,7).toString('base64url')}});
    responder.runtimeReady('123e4567-e89b-42d3-a456-426614174000');
    responder.close();
    assert.equal(sent.length,1);
    const records=readLocalDiagnostics().records.filter(record=>record.component==='document'&&record.stage==='document.runtime');
    assert.ok(records.some(record=>record.outcome==='accepted'));
    assert.ok(records.some(record=>record.outcome==='initialized'));
    assert.ok(records.some(record=>record.outcome==='sent'));
    assert.ok(records.every(record=>!('request' in record)&&!('origin' in record)&&!('deskId' in record)));
});
