import test from 'node:test';
import assert from 'node:assert/strict';
import DevelopmentHost from '../../src/DevelopmentHost.mjs';
test('development host rejects non-loopback before loading assets',async()=>{
 let touched=false;
 const host=DevelopmentHost({http:{},createHash(){},assetProvider:{deliveryAssets(){touched=true;}},pipeline:{},staticHandler:{},sourceFactory:{},
  csp:{resourceSources(){return {script:'',connect:'',frame:''};}},routes:{deskRoutes:[]}});
 await assert.rejects(host.startDevelopment({host:'0.0.0.0',documents:new Map(/** @type {Array<[string,Uint8Array]>} */ ([]))}),/loopback/);
 assert.equal(touched,false);
});
