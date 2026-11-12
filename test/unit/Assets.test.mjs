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
 assert.match(assets.get('/').type,/text\/html/);
 assert.equal(assets.get('/admin-availability.mjs').type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/resource-settings-mount.mjs')?.type,'text/javascript; charset=utf-8');
 assert.equal(assets.get('/owner-broker.mjs').body.toString(),'ok');
 assert.equal(assets.get('/owner-broker-worker.mjs').type,'text/javascript; charset=utf-8');
 const branded=await provider.deliveryAssets(new Map([
  ['/application.css',new URL('file:///application.css')],
  ['/application-mark.png',new URL('file:///application-mark.png')],
 ]));
 assert.equal(branded.get('/application.css').type,'text/css; charset=utf-8');
 assert.equal(branded.get('/application-mark.png').type,'image/png');
});
