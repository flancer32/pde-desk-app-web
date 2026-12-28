import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createContainer} from '../Runtime.mjs';

const document = Buffer.from('<html><head><script type="importmap">{}</script></head><body><script>window.ready=true</script></body></html>');
const inlineScripts = [...document.toString().matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .filter(([,attributes])=>!/\bsrc\s*=/i.test(attributes)).map(([, ,content])=>
        `'sha256-${createHash('sha256').update(Buffer.from(content,'utf8')).digest('base64')}'`).join(' ');
const expectedPolicy = `default-src 'none'; script-src 'self' ${inlineScripts}; worker-src 'self'; style-src 'self'; img-src 'self'; manifest-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`;
const documents = new Map(/** @type {Array<[string,Uint8Array]>} */ ([['/',document],['/help/',Buffer.from('<main>Help</main>')],['/legal/',document],['/contacts/',document],['/echo',document],
    ...['/pde/overview','/pde/access','/pde/connections','/pde/activity','/pde/installation'].map(route=>[route,document])]));

for (const mode of ['development','production']) {
    test(`${mode} host serves explicit Resource routes while retaining its CSP`,async()=>{
        const container=createContainer();
        const token=mode==='development'?'Pde_Desk_Web_DevelopmentHost$':'Pde_Desk_Web_ProductionHost$';
        const {startDevelopment,startProduction}=await container.get(token);
        const start=mode==='development'?startDevelopment:startProduction;
        const options=mode==='development'
            ? {documents,assets:new Map(),cmsOwnsStaticHandler:true,host:'127.0.0.1',port:0,resourceRoutes:['/echo']}
            : {documents,assets:new Map(),cmsOwnsStaticHandler:true,host:'127.0.0.2',port:0,publicOrigin:'https://desk.test',resourceRoutes:['/echo']};
        const host=await start(options);
        try {
            const response=await fetch(host.origin);
            assert.equal(response.status,200);
            assert.equal(response.headers.get('content-security-policy'),expectedPolicy);
            assert.equal((await fetch(new URL('/echo',host.origin))).status,200,`${mode} host serves its configured Resource document route`);
            assert.equal((await fetch(new URL('/unconfigured',host.origin))).status,404,`${mode} host does not serve arbitrary routes as HTML`);
            const config=await fetch(new URL('/pde/desk/desk-config.mjs',host.origin));
            assert.equal(config.status,200,`${mode} host serves its dynamic configuration under the Desk namespace`);
            assert.match(await config.text(),/trustedOfficeOrigins/);
            assert.equal((await fetch(new URL('/desk-config.mjs',host.origin))).status,404,`${mode} host does not expose the old root resource`);
        } finally {await host.close();}
    });
}

for (const mode of ['development','production']) {
    test(`${mode} host adds only explicitly configured exact HTTPS connect origins`,async()=>{
        const container=createContainer();
        const token=mode==='development'?'Pde_Desk_Web_DevelopmentHost$':'Pde_Desk_Web_ProductionHost$';
        const {startDevelopment,startProduction}=await container.get(token);
        const start=mode==='development'?startDevelopment:startProduction;
        const origins=['https://accounts.spotify.com','https://api.spotify.com'];
        const host=await start({documents,assets:new Map(),cmsOwnsStaticHandler:true,host:mode==='development'?'127.0.0.1':'127.0.0.2',port:0,
            resourceRoutes:['/','/echo'],resourceCsp:{connectOrigins:origins},...(mode==='production'?{publicOrigin:'https://desk.test'}:{})});
        try {
            const response=await fetch(host.origin);
            assert.equal(response.status,200);
            assert.match(response.headers.get('content-security-policy') ?? '',/connect-src 'self' https:\/\/accounts\.spotify\.com https:\/\/api\.spotify\.com;/);
            const resource=await fetch(new URL('/echo',host.origin));
            assert.match(resource.headers.get('content-security-policy') ?? '',/connect-src 'self' https:\/\/accounts\.spotify\.com https:\/\/api\.spotify\.com;/);
            for (const route of ['/pde/overview','/pde/bridge','/help/']) {
                const common=await fetch(new URL(route,host.origin));
                assert.equal(common.status,200);
                assert.match(common.headers.get('content-security-policy') ?? '',/connect-src 'self';/);
                assert.doesNotMatch(common.headers.get('content-security-policy') ?? '',/https:\/\/accounts\.spotify\.com|https:\/\/api\.spotify\.com/);
            }
        } finally {await host.close();}
    });
}

test('production Desk configuration remains namespaced and contains the explicit trusted Office origins',async()=>{
    const container=createContainer();
    const {startProduction}=await container.get('Pde_Desk_Web_ProductionHost$');
    const host=await startProduction({documents,assets:new Map(),cmsOwnsStaticHandler:true,host:'127.0.0.2',port:0,resourceRoutes:['/echo'],
        publicOrigin:'https://desk.test',trustedOfficeOrigins:['https://office.test']});
    try {
        const config=await fetch(new URL('/pde/desk/desk-config.mjs',host.origin));
        assert.equal(config.status,200);
        assert.equal(await config.text(),'export default {"trustedOfficeOrigins":["https://office.test"]}');
        assert.equal((await fetch(new URL('/desk-config.mjs',host.origin))).status,404);
    } finally {await host.close();}
});

for (const mode of ['development','production']) {
    test(`${mode} allows only the actual inline landing styles`, async()=>{
        const container=createContainer();
        const token=mode==='development'?'Pde_Desk_Web_DevelopmentHost$':'Pde_Desk_Web_ProductionHost$';
        const {startDevelopment,startProduction}=await container.get(token);
        const start=mode==='development'?startDevelopment:startProduction;
        const css='body { color: #123; }';
        const landing=Buffer.from(`<html><head><style>${css}</style></head><body>Landing</body></html>`);
        const pageDocuments=new Map(documents);pageDocuments.set('/',landing);
        const options={documents:pageDocuments,assets:new Map(),cmsOwnsStaticHandler:true,host:mode==='development'?'127.0.0.1':'127.0.0.2',port:0,resourceRoutes:['/echo'],...(mode==='production'?{publicOrigin:'https://desk.test'}:{})};
        const host=await start(options);
        try {
            const response=await fetch(host.origin);
            const policy=response.headers.get('content-security-policy') ?? '';
            const hash=createHash('sha256').update(css).digest('base64');
            assert.ok(policy.includes(`style-src 'self' 'sha256-${hash}'`));
            assert.doesNotMatch(policy,/unsafe-inline/);
            assert.equal(await response.text(),landing.toString());
            const other=await fetch(new URL('/echo',host.origin));
            assert.doesNotMatch(other.headers.get('content-security-policy') ?? '',new RegExp(`style-src[^;]*sha256-`));
        } finally {await host.close();}
    });
}
