import test from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';
import {fileURLToPath} from 'node:url';
import Assets from '../../src/Assets.mjs';
test('asset provider rejects unapproved Resource paths and serves approved ones', async()=>{
 const provider=Assets({readFile:async()=>Buffer.from('ok'),path,fileURLToPath,findPackageJSON:()=>'/package/package.json'});
 await assert.rejects(provider.deliveryAssets(new Map([['/secret',new URL('file:///secret')]])),/Unsupported Resource asset/);
 const assets=await provider.deliveryAssets(new Map([['/resource/Test.mjs',new URL('file:///test')]]));
 assert.equal(assets.get('/resource/Test.mjs').body.toString(),'ok');
 assert.equal(assets.has('/'),false);
 assert.equal(assets.get('/admin-availability.mjs').type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/capabilities.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/dashboard.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/resource-settings-mount.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/readiness.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/owner-broker.mjs').body.toString(),'ok');
 assert.equal(assets.get('/owner-broker-worker.mjs').type,'text/javascript; charset=utf-8');
 assert.equal(assets.has('/document-lifecycle.mjs'),true);
 assert.equal(assets.get('/document-lifecycle.mjs').type,'text/javascript; charset=utf-8');
 for (const path of ['/echo.mjs','/echo-definition.mjs','/lib/echo.mjs','/lib/echo-definition.mjs'])
  assert.equal(assets.has(path),false,`${path} is not a Desk Web asset`);
 const branded=await provider.deliveryAssets(new Map([
  ['/application.css',new URL('file:///application.css')],
  ['/application-mark.png',new URL('file:///application-mark.png')],
  ['/application-icon-192.png',new URL('file:///application-icon-192.png')],
  ['/manifest.webmanifest',new URL('file:///manifest.webmanifest')],
 ]));
 assert.equal(branded.get('/application.css').type,'text/css; charset=utf-8');
 assert.equal(branded.get('/application-mark.png').type,'image/png');
 assert.equal(branded.get('/application-icon-192.png').type,'image/png');
 assert.equal(branded.get('/manifest.webmanifest').type,'application/manifest+json; charset=utf-8');
});

test('Desk static source inventory contains assets only, without an HTML document source', async()=>{
 const provider=Assets({readFile:async()=>Buffer.from('ok'),path,fileURLToPath,findPackageJSON:()=>'/package/package.json'});
 const sourceFactory={create:options=>options};
 const standard=provider.staticSources(sourceFactory);
 assert.deepEqual(standard.map(source=>source.prefix),['/src/','/core/src/','/wire/src/','/di/']);
});
