// @ts-check
/** @namespace Pde_Desk_Web_ProductionHost @description Desk production delivery through the TeqFW Web static handler. */
/** @param {object} deps
 * @param {any} deps.http
 * @param {any} deps.createHash
 * @param {any} deps.assetProvider
 * @param {any} deps.pipeline
 * @param {any} deps.staticHandler
 * @param {any} deps.sourceFactory
 * @returns {object} */
export default function ProductionHost({http,createHash,assetProvider,pipeline,staticHandler,sourceFactory}) {
/** @param {any} options @returns {Promise<any>} */
async function startProduction(options = {}) {
    const {application = 'pde-desk-web', release = 'unpackaged', host = '127.0.0.2', port = 4060,
        publicOrigin, trustedOfficeOrigins = [], applicationAssets = new Map(), assets: suppliedAssets,
        cmsOwnsRootDocument = false, cmsOwnsStaticHandler = false} = options;
    const origin = new URL(publicOrigin);
    if (origin.protocol !== 'https:' || origin.origin !== publicOrigin || origin.username || origin.password) throw Error('DELIVERY_ORIGIN must be an exact HTTPS origin');
    if (!['127.0.0.1', '127.0.0.2', '::1'].includes(host) || !Number.isInteger(port) || port < 0 || port > 65535) throw Error('Expected loopback DELIVERY_HOST and valid DELIVERY_PORT');
    if (!Array.isArray(trustedOfficeOrigins) || trustedOfficeOrigins.length > 16 || new Set(trustedOfficeOrigins).size !== trustedOfficeOrigins.length ||
        trustedOfficeOrigins.some(value => {try {const parsed = new URL(value); return parsed.origin !== value || parsed.protocol !== 'https:' || parsed.username || parsed.password;}
            catch {return true;}})) throw Error('Expected an explicit allowlist of exact HTTPS Office origins');
    if (!/^[a-z][a-z0-9-]+$/.test(application) || !/^(?:unpackaged|[a-f0-9]{40}-[1-9][0-9]*-[1-9][0-9]*)$/.test(release)) throw Error('Invalid application/release identity');
    const assets = suppliedAssets ?? await assetProvider.deliveryAssets(applicationAssets);
    const dynamic = new Map([...assets].filter(([path]) => path !== '/'));
    const html = Buffer.from(assets.get('/').body);
    const map = html.toString().match(/<script type="importmap">([^<]+)<\/script>/)?.[1];
    if (!map) throw Error('Missing browser import map');
    const hash = createHash('sha256').update(map).digest('base64');
    const identity = JSON.stringify({application,release});
    await staticHandler.init({sources:assetProvider.staticSources(sourceFactory, {cmsOwnsRootDocument})});
    let internalOrigin = '';
    pipeline.addHandler({
        getRegistrationInfo:() => ({name:'Pde_Desk_Web_ProductionHost',stage:'PROCESS',before:['Fl32_Cms_Back_Web_Handler_Template','TeqFw_Web_Back_Handler_Static']}),
        /** @param {any} context */
        async handle(context) {
            const {request,response}=context;
            response.setHeader('Cache-Control','no-store');response.setHeader('X-Content-Type-Options','nosniff');response.setHeader('Referrer-Policy','origin');
            const frameAncestors = trustedOfficeOrigins.length ? trustedOfficeOrigins.join(' ') : "'none'";
            response.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'self' 'sha256-${hash}'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors ${frameAncestors}; base-uri 'none'; form-action 'none'`);
            if (`http://${request.headers.host}` !== internalOrigin || !['GET','HEAD'].includes(request.method)) {
                response.writeHead(403);response.end();context.completed=true;return;
            }
            const path=request.url;
            if (path === '/.well-known/pde-release' || path === '/desk-config.mjs' || dynamic.has(path)) {
                const asset = path === '/.well-known/pde-release' ? {body:identity,type:'application/json; charset=utf-8'} :
                    path === '/desk-config.mjs' ? {body:'export default '+JSON.stringify({trustedOfficeOrigins}),type:'text/javascript; charset=utf-8'} : dynamic.get(path);
                response.writeHead(200,{'Content-Type':asset.type ?? 'text/javascript; charset=utf-8'});
                response.end(request.method === 'HEAD' ? undefined : asset.body);context.completed=true;return;
            }
            if (['/connect','/monitor','/settings','/dashboard','/about'].includes(path)) request.url='/';
        },
    });
    if (!cmsOwnsStaticHandler) pipeline.addHandler(staticHandler);
    pipeline.lockHandlers();
    const server=http.createServer();
    server.on('request',(/** @type {any} */ request,/** @type {any} */ response)=>{void pipeline.handleRequest(request,response);});
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,()=>resolve(undefined));});
    server.headersTimeout=10000;server.requestTimeout=10000;server.keepAliveTimeout=1000;
    const address=server.address();if(!address||typeof address==='string')throw Error('TCP address required');
    internalOrigin=`http://${host.includes(':')?'['+host+']':host}:${address.port}`;
    return {origin:internalOrigin,async close(){const force=setTimeout(()=>server.closeAllConnections(),5000);force.unref();
        try{await new Promise((resolve,reject)=>server.close((/** @type {NodeJS.ErrnoException|null} */ error)=>error?reject(error):resolve(undefined)));}finally{clearTimeout(force);}}};
}
return {startProduction};
}
export const __deps__ = Object.freeze({default:Object.freeze({http:'node:http__default',createHash:'node:crypto__createHash',assetProvider:'Pde_Desk_Web_Assets$',
    pipeline:'TeqFw_Web_Back_PipelineEngine$',staticHandler:'TeqFw_Web_Back_Handler_Static$',sourceFactory:'TeqFw_Web_Back_Dto_Source__Factory$'})});
