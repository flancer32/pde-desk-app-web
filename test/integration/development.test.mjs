import test from 'node:test';
import assert from 'node:assert/strict';
import {createContainer} from '../Runtime.mjs';
const container = createContainer();
const {startDevelopment} = await container.get('Pde_Desk_Web_DevelopmentHost$');
test('public development host starts the closed Browser app graph and restricts delivery',async()=>{
    const documents = new Map(/** @type {Array<[string,Uint8Array]>} */ ([
        ['/',Buffer.from('<main>Public page</main>')],['/echo',Buffer.from('<main>Resource page</main>')],
        ...['/pde/overview','/pde/access','/pde/connections','/pde/activity','/pde/installation'].map(route=>[route,Buffer.from('<main>PDE page<script>window.pdeReady=true;</script></main>')]),
    ]));
    const host=await startDevelopment({documents,trustedOfficeOrigins:['http://127.0.0.1:3000'],resourceCsp:{sameOriginFrames:true},resourceRoutes:['/echo']});
    try {
        const html=await fetch(host.origin,{redirect:'manual'});assert.equal(html.status,200);
        assert.equal(html.headers.get('location'),null,'public root content is delivered directly');
        assert.equal(await html.text(),'<main>Public page</main>');
        assert.doesNotMatch(html.headers.get('content-security-policy') ?? '',/sha256-/,'public content has no inline runtime bootstrap');
        for (const route of ['/settings/','/about/','/help/','/legal/','/contacts/'])
            assert.equal((await fetch(host.origin+route)).status,404,`${route} may be omitted by this Desk`);
        for (const route of ['/pde/overview','/pde/access','/pde/connections','/pde/activity','/pde/installation'])
            assert.match(await (await fetch(host.origin+route,{redirect:'manual'})).text(),/PDE page/,route);
        const resourceEntry=await fetch(host.origin+'/echo',{redirect:'manual'});
        assert.equal(resourceEntry.status,200,'configured Resource entry');
        assert.equal(await resourceEntry.text(),'<main>Resource page</main>','Resource entry has its own document');
        assert.equal((await fetch(host.origin+'/unconfigured',{redirect:'manual'})).status,404,'unconfigured paths do not fall through to Desk HTML');
        const pdeHtml=await fetch(host.origin+'/pde/access');
        assert.match(pdeHtml.headers.get('content-security-policy') ?? '',/sha256-/,'PDE inline bootstrap is allowed by its route-specific policy');
        const pdeDocument=await pdeHtml.text();
        assert.match(pdeDocument,/PDE page/);
        const resourceCsp=resourceEntry.headers.get('content-security-policy') ?? '';
        assert.doesNotMatch(resourceCsp,/sha256-/,'Resource document policy does not inherit the PDE inline bootstrap');
        assert.doesNotMatch(resourceCsp,/frame-ancestors[^;]*'self'/,'ordinary Resource documents retain their existing ancestor allowlist');
        const bridgeCsp=(await fetch(host.origin+'/pde/bridge')).headers.get('content-security-policy') ?? '';
        assert.match(bridgeCsp,/frame-src 'self'/,'the configured bridge may be framed by this Desk');
        assert.match(bridgeCsp,/frame-ancestors 'self' http:\/\/127\.0\.0\.1:3000/,'only the bridge permits same-origin ancestors in addition to the configured Office origin');
        assert.doesNotMatch(pdeHtml.headers.get('content-security-policy') ?? '',/frame-ancestors[^;]*'self'/,'PDE documents retain their existing ancestor allowlist');
        const policy=pdeHtml.headers.get('content-security-policy') ?? '';
        assert.doesNotMatch(policy,/wasm-unsafe-eval|web\.telegram\.org/);
        const config=await fetch(host.origin+'/pde/desk/desk-config.mjs');assert.match(await config.text(),/http:\/\/127.0.0.1:3000/);
        for (const path of ['/pde/desk/src/Application.mjs','/pde/desk/wire/src/Wire.mjs','/pde/desk/core/src/Desk.mjs',
            '/pde/src/Routes.mjs',
            '/pde/desk/log/Provider.mjs','/pde/desk/log-console/Writer.mjs','/pde/desk/log-policy.mjs','/pde/desk/di/esm.js',
            '/pde/desk/Application.mjs','/pde/desk/capabilities.mjs','/pde/desk/diagnostics.mjs','/pde/desk/diagnosticsView.mjs'])
            assert.equal((await fetch(host.origin+path)).status,200,path);
        assert.match(await (await fetch(host.origin+'/pde/src/Routes.mjs')).text(),/PDE_ADMIN_ROUTE/);
        const di=await fetch(host.origin+'/pde/desk/di/esm.js');
        assert.match(di.headers.get('content-type') ?? '',/^text\/javascript(?:;|$)/);
        assert.ok((await di.text()).includes('export{'),'the browser DI module loads from its public URL');
        assert.equal((await fetch(host.origin+'/di/esm.js')).status,404,'the obsolete root DI URL is not published');
        assert.equal((await fetch(host.origin+'/package.json')).status,404);
        assert.equal((await fetch(host.origin+'/desk-config.mjs')).status,404);
        assert.equal((await fetch(host.origin,{method:'POST'})).status,403);
    } finally {await host.close();}
    await assert.rejects(startDevelopment({host:'0.0.0.0'}));
    await assert.rejects(startDevelopment({resourceRoutes:['/echo'],documents:new Map(/** @type {Array<[string,Uint8Array]>} */ ([
        ['/',Buffer.from('root')],['/echo',Buffer.from('resource')],
        ...['/pde/overview','/pde/access','/pde/connections','/pde/activity','/pde/installation'].map(route=>[route,Buffer.from('PDE')]),
        ['/pde/desk/desk-config.mjs',Buffer.from('shadow')],
    ]))}),/Rendered documents/,'document routes cannot shadow Desk assets');
    await assert.rejects(startDevelopment({resourceRoutes:['/echo'],document:Buffer.from('legacy')}),/Rendered documents/,
        'a single fallback document cannot stand in for explicit route documents');
});
