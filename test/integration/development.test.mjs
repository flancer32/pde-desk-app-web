import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createContainer} from '../Runtime.mjs';
const container = createContainer();
const {startDevelopment} = await container.get('Pde_Desk_Web_DevelopmentHost$');
test('public development host starts the closed Browser app graph and restricts delivery',async()=>{
    const document=await (await import('node:fs/promises')).readFile(new URL('../../tmpl/web/document.html', import.meta.url));
    const host=await startDevelopment({document,trustedOfficeOrigins:['http://127.0.0.1:3000']});
    try {
        const html=await fetch(host.origin);assert.equal(html.status,200);
        const document=await html.text();
        assert.match(document,/<main id="desk-loading"/);
        assert.match(document,/id="desk-app" hidden/);
        assert.doesNotMatch(document,/<nav|data-route-view|data-desk-route|<form|<textarea|Dashboard|Settings/);
        const bootstrap=document.match(/<script>([\s\S]*?)<\/script>/)?.[1];
        assert.ok(bootstrap,'the loading bootstrap is inline');
        const hash=createHash('sha256').update(Buffer.from(bootstrap,'utf8')).digest('base64');
        assert.ok((html.headers.get('content-security-policy') ?? '').includes(`'sha256-${hash}'`));
        const config=await fetch(host.origin+'/desk-config.mjs');assert.match(await config.text(),/http:\/\/127.0.0.1:3000/);
        for (const path of ['/src/Application.mjs','/wire/src/Wire.mjs','/core/src/Desk.mjs','/di/esm.js','/Application.mjs','/capabilities.mjs'])
            assert.equal((await fetch(host.origin+path)).status,200,path);
        assert.equal((await fetch(host.origin+'/package.json')).status,404);
        assert.equal((await fetch(host.origin,{method:'POST'})).status,403);
    } finally {await host.close();}
    await assert.rejects(startDevelopment({host:'0.0.0.0'}));
});
