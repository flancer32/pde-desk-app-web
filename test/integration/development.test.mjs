import test from 'node:test';
import assert from 'node:assert/strict';
import Container from '@teqfw/di';
const container = new Container({namespaces:[{prefix:'Pde_Desk_Web_',target:new URL('../../src/',import.meta.url).href,defaultExt:'.mjs'}]});
const {startDevelopment} = await container.get('Pde_Desk_Web_DevelopmentHost$');
test('public development host starts the closed Browser app graph and restricts delivery',async()=>{
    const host=await startDevelopment({trustedOfficeOrigins:['http://127.0.0.1:3000']});
    try {
        const html=await fetch(host.origin);assert.equal(html.status,200);assert.match(await html.text(),/PDE Desk/);
        const config=await fetch(host.origin+'/desk-config.mjs');assert.match(await config.text(),/http:\/\/127.0.0.1:3000/);
        for (const path of ['/src/Application.mjs','/wire.mjs','/core.mjs','/teqfw-di.mjs','/application.mjs'])
            assert.equal((await fetch(host.origin+path)).status,200,path);
        assert.equal((await fetch(host.origin+'/package.json')).status,404);
        assert.equal((await fetch(host.origin,{method:'POST'})).status,403);
    } finally {await host.close();}
    await assert.rejects(startDevelopment({host:'0.0.0.0'}));
});
