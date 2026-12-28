// @ts-check
/** @namespace Pde_Desk_Web_ProductionHost @description Desk production delivery through the TeqFW Web static handler. */
/** @param {object} deps
 * @param {any} deps.http
 * @param {any} deps.createHash
 * @param {any} deps.assetProvider
 * @param {any} deps.pipeline
 * @param {any} deps.staticHandler
 * @param {any} deps.sourceFactory
 * @param {any} deps.csp
 * @param {any} deps.routes
 * @returns {Pde_Desk_Web_ProductionHost} */
export default function ProductionHost({http,createHash,assetProvider,pipeline,staticHandler,sourceFactory,csp,routes}) {
/** @param {any} options @returns {Promise<any>} */
async function startProduction(options = {}) {
    const {application = 'pde-desk-web', release = 'unpackaged', host = '127.0.0.2', port = 4060,logPolicyRules={'*':'info'},
        publicOrigin, trustedOfficeOrigins = [], resourceCsp = {}, resourceRoutes = [], applicationAssets = new Map(), assets: suppliedAssets,
        documents: suppliedDocuments, cmsOwnsStaticHandler = false} = options;
    const origin = new URL(publicOrigin);
    if (origin.protocol !== 'https:' || origin.origin !== publicOrigin || origin.username || origin.password) throw Error('DELIVERY_ORIGIN must be an exact HTTPS origin');
    if (!['127.0.0.1', '127.0.0.2', '::1'].includes(host) || !Number.isInteger(port) || port < 0 || port > 65535) throw Error('Expected loopback DELIVERY_HOST and valid DELIVERY_PORT');
    if (!Array.isArray(trustedOfficeOrigins) || trustedOfficeOrigins.length > 16 || new Set(trustedOfficeOrigins).size !== trustedOfficeOrigins.length ||
        trustedOfficeOrigins.some(value => {try {const parsed = new URL(value); return parsed.origin !== value || parsed.protocol !== 'https:' || parsed.username || parsed.password;}
            catch {return true;}})) throw Error('Expected an explicit allowlist of exact HTTPS Office origins');
    if (!/^[a-z][a-z0-9-]+$/.test(application) || !/^(?:unpackaged|[a-f0-9]{40}-[1-9][0-9]*-[1-9][0-9]*)$/.test(release)) throw Error('Invalid application/release identity');
    const resourceSources = csp.resourceSources(resourceCsp);
    const assets = suppliedAssets ?? await assetProvider.deliveryAssets(applicationAssets);
    if (assets.has('/')) throw Error('HTML document must be supplied separately from delivery assets');
    const dynamic = new Map(assets);
    dynamic.set('/pde/desk/desk-config.mjs',{body:'export default '+JSON.stringify({trustedOfficeOrigins}),type:'text/javascript; charset=utf-8'});
    dynamic.set('/pde/desk/log-policy.mjs',{body:'export default '+JSON.stringify(logPolicyRules),type:'text/javascript; charset=utf-8'});
    const standardDocuments = [...routes.deskRoutes,'/pde/bridge'];
    const optionalCommonDocuments=['/','/settings/','/about/','/help/','/legal/','/contacts/'];
    if (!Array.isArray(resourceRoutes) || resourceRoutes.length > 32 || new Set(resourceRoutes).size !== resourceRoutes.length ||
        resourceRoutes.some(route => typeof route !== 'string' || !/^\/(?:[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*)?$/.test(route) ||
            route === '/pde' || route.startsWith('/pde/') || route === '/own' || route.startsWith('/own/') ||
            route.startsWith('/.well-known/') || standardDocuments.includes(route) || dynamic.has(route))) throw Error('Expected explicit Resource document routes outside reserved Desk namespaces');
    const defaultRoutes = [...standardDocuments, ...resourceRoutes];
    const documents = suppliedDocuments instanceof Map ? new Map(suppliedDocuments) : null;
    if (documents && !documents.has('/pde/bridge')) documents.set('/pde/bridge',await assetProvider.bridgeDocument());
    if (!documents || defaultRoutes.some(route => !documents.has(route)) || [...documents].some(([route, body]) =>
        typeof route !== 'string' || !/^\/(?:[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*)?$/.test(route)&&!optionalCommonDocuments.includes(route) ||
        route === '/pde' || route === '/own' || route.startsWith('/own/') || route.startsWith('/.well-known/') ||
        route.startsWith('/pde/') && !defaultRoutes.includes(route) || !defaultRoutes.includes(route)&&!optionalCommonDocuments.includes(route) ||
        dynamic.has(route) || !(body instanceof Uint8Array) || !body.byteLength))
        throw Error('Rendered documents must cover the explicit Resource and standard PDE routes');
    const documentAssets = new Map([...documents].map(([route, body]) => {
        const html = Buffer.from(body);
        const markup = html.toString('utf8');
        const scripts = [...markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
            .filter(([, attributes]) => !/\bsrc\s*=/i.test(attributes)).map(([, , content]) => content);
        const hashes = [...new Set(scripts.map(content => createHash('sha256').update(Buffer.from(content, 'utf8')).digest('base64')))]
            .map(hash => `'sha256-${hash}'`).join(' ');
        const styles = [...markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)].map(([, content]) => content);
        const styleHashes = [...new Set(styles.map(content => createHash('sha256').update(Buffer.from(content, 'utf8')).digest('base64')))]
            .map(hash => `'sha256-${hash}'`).join(' ');
        return [route, {html, hashes, styleHashes}];
    }));
    const identity = JSON.stringify({application,release});
    await staticHandler.init({sources:assetProvider.staticSources(sourceFactory)});
    let internalOrigin = '';
    pipeline.addHandler({
        getRegistrationInfo:() => ({name:'Pde_Desk_Web_ProductionHost',stage:'PROCESS',before:['Fl32_Cms_Back_Web_Handler_StaticRoute','Fl32_Cms_Back_Web_Handler_Template','TeqFw_Web_Back_Handler_Static']}),
        /** @param {any} context */
        async handle(context) {
            const {request,response}=context;
            response.setHeader('Cache-Control','no-store');response.setHeader('X-Content-Type-Options','nosniff');response.setHeader('Referrer-Policy','origin');
            const path=(request.url ?? '').split('?')[0];
            const allowedAncestors = trustedOfficeOrigins.length ? trustedOfficeOrigins.join(' ') : "'none'";
            const frameAncestors = path === '/pde/bridge' && resourceSources.frame
                ? ["'self'",...trustedOfficeOrigins].join(' ') : allowedAncestors;
            const documentAsset = documentAssets.get(path);
            const resourceConnectOrigins = resourceRoutes.includes(path) ? resourceSources.connectOrigins : '';
            response.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'self' ${resourceSources.script ? resourceSources.script+' ' : ''}${documentAsset?.hashes ?? ''}; worker-src 'self'; style-src 'self'${documentAsset?.styleHashes ? ' '+documentAsset.styleHashes : ''}; img-src 'self'; manifest-src 'self'; connect-src 'self'${resourceSources.connect ? ' '+resourceSources.connect : ''}${resourceConnectOrigins ? ' '+resourceConnectOrigins : ''};${resourceSources.frame ? ' frame-src '+resourceSources.frame+';' : ''} frame-ancestors ${frameAncestors}; base-uri 'none'; form-action 'none'`);
            if (`http://${request.headers.host}` !== internalOrigin || !['GET','HEAD'].includes(request.method)) {
                response.writeHead(403);response.end();context.completed=true;return;
            }
            const cacheControl = assetProvider.cacheControl(path);
            if (cacheControl) response.setHeader('Cache-Control',cacheControl);
            if (documentAsset) {
                response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':documentAsset.html.length});
                response.end(request.method === 'HEAD' ? undefined : documentAsset.html);context.completed=true;return;
            }
            if (path === '/.well-known/pde-release' || dynamic.has(path)) {
                const asset = path === '/.well-known/pde-release' ? {body:identity,type:'application/json; charset=utf-8'} : dynamic.get(path);
                response.writeHead(200,{'Content-Type':asset.type ?? 'text/javascript; charset=utf-8'});
                response.end(request.method === 'HEAD' ? undefined : asset.body);context.completed=true;return;
            }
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
    pipeline:'TeqFw_Web_Back_PipelineEngine$',staticHandler:'TeqFw_Web_Back_Handler_Static$',sourceFactory:'TeqFw_Web_Back_Dto_Source__Factory$',csp:'Pde_Desk_Web_Csp$',routes:'Pde_Desk_Web_Routes$'})});
