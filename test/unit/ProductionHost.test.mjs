import test from 'node:test';
import assert from 'node:assert/strict';
import ProductionHost from '../../src/ProductionHost.mjs';
test('production host refuses an insecure public origin before loading assets',async()=>{
 let touched=false;
 const host=ProductionHost({http:{},createHash(){},assetProvider:{deliveryAssets(){touched=true;}},pipeline:{},staticHandler:{},sourceFactory:{},
  csp:{resourceSources(){return {script:'',connect:'',frame:''};}},routes:{deskRoutes:[]}});
 await assert.rejects(host.startProduction({publicOrigin:'http://desk.example',documents:new Map(/** @type {Array<[string,Uint8Array]>} */ ([]))}),/HTTPS/);
 assert.equal(touched,false);
});
