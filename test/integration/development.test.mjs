import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createContainer} from '../Runtime.mjs';
const container = createContainer();
const {startDevelopment} = await container.get('Pde_Desk_Web_DevelopmentHost$');
test('public development host starts the closed Browser app graph and restricts delivery',async()=>{
    const document=await (await import('node:fs/promises')).readFile(new URL('../../tmpl/web/document.html', import.meta.url));
    const host=await startDevelopment({document,trustedOfficeOrigins:['http://127.0.0.1:3000'],resourceRoutes:['/echo']});
    try {
        const html=await fetch(host.origin,{redirect:'manual'});assert.equal(html.status,200);
        assert.equal(html.headers.get('location'),null,'the Resource-first root does not redirect into /pde/');
        const document=await html.text();
        assert.match(document,/<main id="desk-loading"/);
        assert.match(document,/id="desk-app" hidden/);
        assert.doesNotMatch(document,/<nav|data-route-view|data-desk-route|<form|<textarea|Dashboard|Settings/);
        for (const route of ['/pde/about','/pde/dashboard','/pde/connect','/pde/settings','/pde/monitor'])
            assert.equal((await fetch(host.origin+route,{redirect:'manual'})).status,200,route);
        const resourceEntry=await fetch(host.origin+'/echo',{redirect:'manual'});
        assert.equal(resourceEntry.status,200,'configured Resource entry');
        assert.equal(await resourceEntry.text(),document,'Resource entry and standard routes serve the same Desk document');
        assert.equal((await fetch(host.origin+'/unconfigured',{redirect:'manual'})).status,404,'unconfigured paths do not fall through to Desk HTML');
        const inlineHashes=[...document.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
            .filter(([,attributes])=>! /\bsrc\s*=/i.test(attributes))
            .map(([, ,content])=>`'sha256-${createHash('sha256').update(Buffer.from(content,'utf8')).digest('base64')}'`);
        assert.ok(inlineHashes.length,'the loading bootstrap is inline');
        const policy=html.headers.get('content-security-policy') ?? '';
        assert.equal(policy,`default-src 'none'; script-src 'self' ${inlineHashes.join(' ')}; worker-src 'self'; style-src 'self'; img-src 'self'; manifest-src 'self'; connect-src 'self'; frame-ancestors http://127.0.0.1:3000; base-uri 'none'; form-action 'none'`);
        assert.doesNotMatch(policy,/wasm-unsafe-eval|web\.telegram\.org/);
        const config=await fetch(host.origin+'/pde/desk/desk-config.mjs');assert.match(await config.text(),/http:\/\/127.0.0.1:3000/);
        for (const path of ['/pde/desk/src/Application.mjs','/pde/desk/wire/src/Wire.mjs','/pde/desk/core/src/Desk.mjs',
            '/pde/desk/log/Provider.mjs','/pde/desk/log-console/Writer.mjs','/pde/desk/log-policy.mjs','/pde/desk/di/esm.js',
            '/pde/desk/Application.mjs','/pde/desk/capabilities.mjs','/pde/desk/diagnostics.mjs','/pde/desk/diagnostics-view.mjs'])
            assert.equal((await fetch(host.origin+path)).status,200,path);
        const di=await fetch(host.origin+'/pde/desk/di/esm.js');
        assert.match(di.headers.get('content-type') ?? '',/^text\/javascript(?:;|$)/);
        assert.ok((await di.text()).includes('export{'),'the browser DI module loads from its public URL');
        assert.equal((await fetch(host.origin+'/di/esm.js')).status,404,'the obsolete root DI URL is not published');
        assert.equal((await fetch(host.origin+'/package.json')).status,404);
        assert.equal((await fetch(host.origin+'/desk-config.mjs')).status,404);
        assert.equal((await fetch(host.origin,{method:'POST'})).status,403);
    } finally {await host.close();}
    await assert.rejects(startDevelopment({host:'0.0.0.0'}));
});
