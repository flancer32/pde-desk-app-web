import test from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';
import {fileURLToPath} from 'node:url';
import Assets from '../../src/Assets.mjs';
test('asset provider rejects unapproved Resource paths and serves approved ones', async()=>{
 /** @type {any} */ const provider=Assets(/** @type {any} */ ({readFile:async()=>Buffer.from('ok'),path,fileURLToPath,findPackageJSON:()=>'/package/package.json'}));
 await assert.rejects(provider.deliveryAssets(new Map([['/secret',new URL('file:///secret')]])),/Unsupported Resource asset/);
 const assets=await provider.deliveryAssets(new Map([['/own/resource/Test.mjs',new URL('file:///test')]]));
 assert.equal(assets.get('/own/resource/Test.mjs').body.toString(),'ok');
 assert.equal(assets.has('/'),false);
 assert.equal(assets.get('/pde/desk/adminAvailability.mjs').type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/policyEditor.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/capabilities.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/deskComponents.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/dashboard.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/resourceOperation.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/officeLabels.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/diagnostics.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/diagnosticsView.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/diagnostics-view.mjs')?.type,'text/javascript; charset=utf-8');
 for (const name of ['bg-light.webp','bg-dark.webp']) assert.equal(assets.get('/pde/desk/img/'+name)?.type,'image/webp');
 assert.equal(assets.get('/pde/desk/pdePages.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/log-console/Writer.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/bootstrap.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/officeContext.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/resource-entry.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.has('/pde/desk/trust-view.mjs'),false);
 assert.equal(assets.has('/pde/desk/presentation.mjs'),false);
 assert.equal(assets.get('/pde/desk/readiness.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/runtimeClient.mjs').body.toString(),'ok');
 assert.equal(assets.get('/pde/desk/runtime-client.mjs').body.toString(),'ok');
 assert.equal(assets.get('/pde/desk/runtime-worker.mjs').type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/pde/desk/runtime-command-admission.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.has('/pde/desk/document-lifecycle.mjs'),true);
 assert.equal(assets.get('/pde/desk/document-lifecycle.mjs').type,'text/javascript; charset=utf-8');
 for (const path of ['/echo.mjs','/echo-definition.mjs','/lib/echo.mjs','/lib/echo-definition.mjs'])
  assert.equal(assets.has(path),false,`${path} is not a Desk Web asset`);
 const branded=await provider.deliveryAssets(new Map([
  ['/own/application.css',new URL('file:///application.css')],
  ['/own/application-mark.png',new URL('file:///application-mark.png')],
  ['/own/application-icon-192.png',new URL('file:///application-icon-192.png')],
  ['/own/manifest.webmanifest',new URL('file:///manifest.webmanifest')],
 ]));
 assert.equal(branded.get('/own/application.css').type,'text/css; charset=utf-8');
 assert.equal(branded.get('/own/application-mark.png').type,'image/png');
 assert.equal(branded.get('/own/application-icon-192.png').type,'image/png');
 assert.equal(branded.get('/own/manifest.webmanifest').type,'application/manifest+json; charset=utf-8');
});

test('Desk static source inventory contains assets only, without an HTML document source', async()=>{
 /** @type {any} */ const provider=Assets(/** @type {any} */ ({readFile:async()=>Buffer.from('ok'),path,fileURLToPath,findPackageJSON:()=>'/package/package.json'}));
 const sourceFactory={create:(/** @type {any} */ options)=>options};
 const standard=/** @type {any[]} */ (provider.staticSources(sourceFactory));
 assert.deepEqual(standard.map(source=>source.prefix),['/pde/desk/src/','/pde/desk/core/src/','/pde/desk/wire/src/','/pde/desk/log/','/pde/desk/di/']);
});
