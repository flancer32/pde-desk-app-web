import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root = new URL('../../', import.meta.url);

test('shared PDE document contains runtime infrastructure and no Resource UI', async() => {
    const html = await readFile(new URL('tmpl/web/document.html', root), 'utf8');
    const index = await readFile(new URL('tmpl/web/index.html', root), 'utf8');
    const pages = await readFile(new URL('tmpl/web/pages.html', root), 'utf8');
    const css = await readFile(new URL('web/desk.css', root), 'utf8');
    assert.match(index, /extends "document\.html"/);
    assert.match(html, /<div id="desk-loading"/);
    assert.match(html, /id="desk-app" hidden><\/div>/);
    assert.match(html, /PDE administration requires JavaScript/);
    assert.match(html, /import\('\/pde\/desk\/desk-entry\.mjs'\)\.catch/);
    assert.match(html, /desk-owner-view" hidden/);
    assert.doesNotMatch(html, /desk-trust-view/);
    assert.match(html, /desk-presentation-failure" role="alert"/);
    assert.match(pages, /data-pde-page/);
    assert.doesNotMatch(html, /<form|<textarea|<output/);
    assert.match(css, /\.desk-menu nav\{[^}]*overflow-y:auto/);
    assert.match(css, /@media \(max-width:36rem\)/);
    assert.ok(html.indexOf('id="desk-presentation-failure"') > html.indexOf('id="desk-app"'),
        'the late-presentation alert is outside the Resource mount');
});

test('Desk bootstrap delegates application composition through bounded capabilities', async() => {
    const startup = await readFile(new URL('web/desk.mjs', root), 'utf8');
    const capabilities = await readFile(new URL('web/capabilities.mjs', root), 'utf8');
    assert.match(startup, /deskComponents\.createCapabilities/);
    assert.match(startup, /deskComponents\.mountPdePages\(/);
    assert.doesNotMatch(startup, /presentation\.mount\(/);
    assert.match(startup, /const client=await connectRuntime\(\{setDiagnosticRelay,adapters,defaultExposition/);
    assert.match(startup, /applicationPresentation\?\.render\?\.\(\{route\}\)/,
        'SharedWorker state updates refresh the active owner-scoped page while preserving Access drafts');
    assert.doesNotMatch(startup, /Pde_Desk_Core_|Pde_Wire_|openInstallation/,
        'document presentation does not compose Core, Wire or installation storage');
    const worker = await readFile(new URL('web/runtime-worker.mjs', root), 'utf8');
    assert.match(worker, /composition\.start\(/);
    assert.match(worker, /dispatchOperation/);
    assert.doesNotMatch(worker, /\/own\/application\.mjs|resourceApplication/,
        'the SharedWorker does not import Resource modules');
    const resourcePage = await readFile(new URL('tmpl/web/resource-document.html', root), 'utf8');
    const sharedLayout = await readFile(new URL('tmpl/web/layout.html', root), 'utf8');
    const publicPage = await readFile(new URL('tmpl/web/public-document.html', root), 'utf8');
    const helpPage = await readFile(new URL('tmpl/web/help-document.html', root), 'utf8');
    assert.match(resourcePage,/resource-entry\.mjs/);
    assert.doesNotMatch(resourcePage,/desk-entry\.mjs|runtimeClient|SharedWorker/);
    assert.match(sharedLayout,/block resource_links/);
    assert.match(sharedLayout,/block help_links/);
    assert.doesNotMatch(sharedLayout, /desk-primary-nav/, 'fixed bottom navigation is absent');
    assert.match(sharedLayout, /desk-footer/, 'informational footer remains');
    for (const label of ['Overview','Access','Activity','Settings'])
        assert.match(sharedLayout,new RegExp(`<span>${label}<\\/span>`),`the shared navigator exposes ${label}`);
    assert.match(sharedLayout, /<summary\s+aria-label="Open navigation"\s+aria-controls="desk-pages-nav">\s*<svg\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<path\s+d="M4 6h16M4 12h16M4 18h16"\s*\/>\s*<\/svg>\s*<\/summary>/,
        'the navigation control has a visible hamburger icon and an accessible name');
    assert.doesNotMatch(sharedLayout,/Echo|echo-preview|echo-settings/,'shared shell has no Resource-specific labels or links');
    assert.doesNotMatch(publicPage,/Echo|echo-/,'public base is Resource-neutral');
    assert.match(helpPage,/Desk help/);
    assert.doesNotMatch(helpPage,/<script\b/i,'help remains readable without JavaScript');
    assert.match(worker,/appendLocalDiagnosticEvent/);
    assert.match(worker,/case 'readLocalDiagnostics'/);
    assert.match(worker,/type==='diagnostic-record'/);
    assert.doesNotMatch(startup, /querySelectorAll\('\[data-route-view\]'/);
    assert.doesNotMatch(startup, /application\.desk\.(?:trustGate|setPolicy)/);
    for (const capability of ['readLocalInstallation', 'readLocalDiagnostics', 'mountDiagnostics',
        'requestOfficeAttachmentApproval', 'approveGateKey', 'saveLocalPolicy'])
        assert.match(capabilities, new RegExp(`\\b${capability}\\b`));
    assert.doesNotMatch(capabilities, /privateKey|localStorage|indexedDB|commandBus/i);
});

test('Office detachment forwards the selected relationship revision through the worker boundary', async() => {
    const startup=await readFile(new URL('web/desk.mjs',root),'utf8');
    const capabilities=await readFile(new URL('web/capabilities.mjs',root),'utf8');
    assert.match(capabilities,/application\.desk\.detach\(office,\{expectedRelationshipRevision:relationshipRevision\}\)/);
    assert.match(startup,/detach\([\s\S]*?guard\)\s*\{\s*const relationshipRevision=guard\?\.expectedRelationshipRevision/);
    assert.match(startup,/request\('removeOfficeAttachment',\{office,relationshipRevision,confirmed:true\}\)/);
});

test('PDE page presentation failures remain distinct and preserve an initialized Runtime', async() => {
    const html = await readFile(new URL('tmpl/web/document.html', root), 'utf8');
    const startup = await readFile(new URL('web/desk.mjs', root), 'utf8');
    const presentationFailure = startup.match(/startupStage = 'starting PDE presentation';([\s\S]*?)\n    }\n}/)?.[1];
    assert.ok(presentationFailure, 'PDE page initialization has an isolated failure boundary');
    assert.match(presentationFailure, /deskFailure:'presentation'/);
    assert.doesNotMatch(presentationFailure, /application\??\.close\(/);
    assert.match(startup, /createDocumentLifecycle\(window,\s*\{[\s\S]*?onRetire:/);
    assert.match(startup, /lifecycle\.acquire\(async\(\)\s*=>\s*\{\s*const client=await connectRuntime/);
    assert.match(startup, /if \(lifecycle\.retired\) return/);
    assert.match(startup, /if \(deskReady\) window\.__pdeDeskFail\?\.\('presentation-late'\)/);
    assert.match(html, /PDE view could not be displayed\. The Runtime and in-flight work remain active\./);
});
