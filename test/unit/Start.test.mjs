import test from 'node:test';
import assert from 'node:assert/strict';
import Start from '../../src/Start.mjs';
test('start rejects a release belonging to another application',async()=>{
 let started=false;
 const service=Start({readFile:async()=>JSON.stringify({application:'wrong'}),createHash(){},production:{startProduction(){started=true;}}});
 await assert.rejects(service.startDelivery({application:'desk',root:new URL('file:///release/')}),/application mismatch/);
 assert.equal(started,false);
});
