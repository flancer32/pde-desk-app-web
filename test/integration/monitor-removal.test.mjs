import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root = new URL('../../', import.meta.url);

test('shared document contains browser infrastructure and no generic Resource UI', async() => {
    const html = await readFile(new URL('tmpl/web/document.html', root), 'utf8');
    const index = await readFile(new URL('tmpl/web/index.html', root), 'utf8');
    const css = await readFile(new URL('web/desk.css', root), 'utf8');
    assert.match(index, /extends "document\.html"/);
    assert.match(html, /<main id="desk-loading"/);
    assert.match(html, /id="desk-app" hidden><\/main>/);
    assert.match(html, /JavaScript is required to initialize this Desk/);
    assert.match(html, /import\('\/pde\/desk\/desk-entry\.mjs'\)\.catch/);
    assert.match(html, /desk-owner-view" hidden/);
    assert.doesNotMatch(html, /desk-trust-view/);
    assert.match(html, /desk-presentation-failure" role="alert"/);
    assert.doesNotMatch(html, /data-route-view|data-desk-route|<nav|dashboard|id="(?:title|status|installation|public-key|resource-settings|gate-key|trust-gate|policy-context|policy-codes|policy|renew-presentation)"/i);
    assert.doesNotMatch(html, /<form|<textarea|<output/);
    assert.doesNotMatch(css, /(?:^|})\s*(?:body|nav|label|button|section)\s*\{/,
        'Desk Web styles only its infrastructure-owned loading and bounded views');
    assert.ok(html.indexOf('id="desk-presentation-failure"') > html.indexOf('</main>\n'),
        'the late-presentation alert is outside the Resource mount');
});

test('Desk bootstrap delegates application composition through bounded capabilities', async() => {
    const startup = await readFile(new URL('web/desk.mjs', root), 'utf8');
    const capabilities = await readFile(new URL('web/capabilities.mjs', root), 'utf8');
    assert.match(startup, /createDeskCapabilities/);
    assert.match(startup, /presentation\.mount\(\{document, container:mount, capabilities, route:/);
    assert.match(startup, /connectDeskRuntime\(\{adapters,defaultExposition/);
    assert.doesNotMatch(startup, /Pde_Desk_Core_|Pde_Wire_|openInstallation/,
        'document presentation does not compose Core, Wire or installation storage');
    const worker = await readFile(new URL('web/runtime-worker.mjs', root), 'utf8');
    assert.match(worker, /composition\.start\(/);
    assert.match(worker, /dispatchOperation/);
    assert.doesNotMatch(worker, /\/own\/application\.mjs|resourceApplication/,
        'the SharedWorker does not import Resource modules');
    assert.match(worker,/appendLocalDiagnosticEvent/);
    assert.match(worker,/case 'readLocalDiagnostics'/);
    assert.match(worker,/type==='diagnostic-record'/);
    assert.doesNotMatch(startup, /querySelectorAll\('\[data-route-view\]'/);
    assert.doesNotMatch(startup, /application\.desk\.(?:trustGate|setPolicy)/);
    for (const capability of ['readLocalInstallation', 'readLocalDiagnostics', 'mountDiagnostics',
        'requestOfficeAttachmentApproval', 'approveGateKey', 'saveLocalPolicy', 'mountResourceSettings'])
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

test('Resource presentation failures remain distinct and preserve an initialized Runtime', async() => {
    const html = await readFile(new URL('tmpl/web/document.html', root), 'utf8');
    const startup = await readFile(new URL('web/desk.mjs', root), 'utf8');
    const presentationFailure = startup.match(/startupStage = 'starting Resource presentation';([\s\S]*?)\n    }\n}/)?.[1];
    assert.ok(presentationFailure, 'presentation initialization has an isolated failure boundary');
    assert.match(presentationFailure, /deskFailure:'presentation'/);
    assert.doesNotMatch(presentationFailure, /application\??\.close\(/);
    assert.match(startup, /createDocumentLifecycle\(window,\s*\{[\s\S]*?onRetire:/);
    assert.match(startup, /lifecycle\.acquire\(async\(\)\s*=>\s*\{\s*const client=await connectDeskRuntime/);
    assert.match(startup, /if \(lifecycle\.retired\) return/);
    assert.match(startup, /if \(deskReady\) window\.__pdeDeskFail\?\.\('presentation-late'\)/);
    assert.match(html, /Desk view could not be displayed\. The Desk Runtime, channels, and in-flight work remain active\./);
});
