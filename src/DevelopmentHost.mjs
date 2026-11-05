// @ts-check
/** @namespace Pde_Desk_Web_DevelopmentHost @description Loopback Desk development host. */
/** @param {any} deps */
export default function DevelopmentHost({http,createHash,assetProvider}) {
/** Explicit loopback development delivery; production HTTPS policy remains separate.
 * @param {{host?:string, port?:number, applicationAssets?:Map<string,URL>, trustedOfficeOrigins?:string[], assets?:Map<string,any>, application?:string, publicOrigin?:string}} [options] */
async function startDevelopment({host = '127.0.0.1', port = 0, applicationAssets = new Map(),
    trustedOfficeOrigins = [], assets: suppliedAssets} = {}) {
    if (!['127.0.0.1','127.0.0.2','::1'].includes(host) || !Number.isInteger(port) || port < 0 || port > 65535)
        throw Error('Development delivery requires loopback host and a valid port');
    if (!Array.isArray(trustedOfficeOrigins) || trustedOfficeOrigins.length > 16 || trustedOfficeOrigins.some(value => {
        try {const u = new URL(value);return u.origin !== value || !(['http:','https:'].includes(u.protocol)) ||
            !['localhost','127.0.0.1','127.0.0.2','[::1]'].includes(u.hostname);} catch {return true;}
    })) throw Error('Development Office origins must be explicit loopback origins');
    const assets = suppliedAssets ?? await assetProvider.deliveryAssets(applicationAssets);
    assets.set('/desk-config.mjs',{body:'export default '+JSON.stringify({trustedOfficeOrigins}),type:'text/javascript; charset=utf-8'});
    const map = Buffer.from(assets.get('/').body).toString().match(/<script type="importmap">([^<]+)<\/script>/)?.[1];
    if (!map) throw Error('Missing browser import map');
    const hash = createHash('sha256').update(map).digest('base64');
    let origin;
    const server = http.createServer((request,response) => {
        response.setHeader('Cache-Control','no-store');
        response.setHeader('X-Content-Type-Options','nosniff');
        response.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'self' 'sha256-${hash}'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors ${trustedOfficeOrigins.join(' ') || "'none'"}; base-uri 'none'; form-action 'none'`);
        if ('http://'+request.headers.host !== origin || !['GET','HEAD'].includes(request.method)) {response.writeHead(403);response.end();return;}
        const path = request.url;
        const asset = ['/about','/connect','/monitor','/settings','/dashboard'].includes(path) ? assets.get('/') : assets.get(path);
        if (!asset) {response.writeHead(404);response.end();return;}
        response.writeHead(200,{'Content-Type':asset.type});response.end(request.method === 'HEAD' ? undefined : asset.body);
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,()=>resolve(undefined));});
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('TCP development address required');
    origin = `http://${host.includes(':') ? '['+host+']' : host}:${address.port}`;
    return {origin,async close() {server.closeAllConnections();await new Promise((resolve,reject)=>server.close(error=>error ? reject(error):resolve(undefined)));}};
}

return {startDevelopment};
}
export const __deps__ = Object.freeze({default:Object.freeze({http:'node:http__default',createHash:'node:crypto__createHash',assetProvider:'Pde_Desk_Web_Assets$'})});
