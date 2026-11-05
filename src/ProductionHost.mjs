// @ts-check
/** @namespace Pde_Desk_Web_ProductionHost @description Desk production delivery host. */
/** @param {any} deps */
export default function ProductionHost({http,createHash,assetProvider}) {
async function startProduction({application = 'pde-desk-web', release = 'unpackaged',
    host = '127.0.0.2', port = 4060, publicOrigin, trustedOfficeOrigins = [],
    applicationAssets = new Map(), assets: suppliedAssets = undefined}) {
    const origin = new URL(publicOrigin);
    if (origin.protocol !== 'https:' || origin.origin !== publicOrigin || origin.username || origin.password) throw Error('DELIVERY_ORIGIN must be an exact HTTPS origin');
    if (!['127.0.0.1', '127.0.0.2', '::1'].includes(host) || !Number.isInteger(port) || port < 0 || port > 65535) throw Error('Expected loopback DELIVERY_HOST and valid DELIVERY_PORT');
    if (!Array.isArray(trustedOfficeOrigins) || trustedOfficeOrigins.length > 16 || new Set(trustedOfficeOrigins).size !== trustedOfficeOrigins.length ||
        trustedOfficeOrigins.some(value => {try {const parsed = new URL(value); return parsed.origin !== value || parsed.protocol !== 'https:' || parsed.username || parsed.password;}
            catch {return true;}})) throw Error('Expected an explicit allowlist of exact HTTPS Office origins');
    if (!/^[a-z][a-z0-9-]+$/.test(application) || !/^(?:unpackaged|[a-f0-9]{40}-[1-9][0-9]*-[1-9][0-9]*)$/.test(release)) throw Error('Invalid application/release identity');
    const assets = suppliedAssets ?? await assetProvider.deliveryAssets(applicationAssets);
    assets.set('/desk-config.mjs', {body:'export default ' + JSON.stringify({trustedOfficeOrigins}), type:'text/javascript; charset=utf-8'});
    const html = Buffer.from(assets.get('/').body).toString();
    const map = html.match(/<script type="importmap">([^<]+)<\/script>/)?.[1];
    if (!map) throw Error('Missing browser import map');
    const hash = createHash('sha256').update(map).digest('base64');
    const identity = JSON.stringify({application, release});
    let internalOrigin;
    const server = http.createServer((req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'origin');
        const frameAncestors = trustedOfficeOrigins.length ? trustedOfficeOrigins.join(' ') : "'none'";
        res.setHeader('Content-Security-Policy', `default-src 'none'; script-src 'self' 'sha256-${hash}'; style-src 'self'; connect-src 'self'; frame-ancestors ${frameAncestors}; base-uri 'none'; form-action 'none'`);
        // Apache preserves neither public Host nor forwarding headers as authority.
        if (`http://${req.headers.host}` !== internalOrigin || !['GET', 'HEAD'].includes(req.method)) {
            res.writeHead(403); res.end(); return;
        }
        const standardRoute = ['/connect', '/monitor', '/settings', '/dashboard', '/about'].includes(req.url);
        const asset = req.url === '/.well-known/pde-release' ? {body: identity, type: 'application/json; charset=utf-8'} :
            standardRoute ? assets.get('/') : assets.get(req.url);
        if (!asset) {res.writeHead(404); res.end(); return;}
        res.writeHead(200, {'Content-Type': asset.type ?? 'text/javascript; charset=utf-8'});
        res.end(req.method === 'HEAD' ? undefined : asset.body);
    });
    await new Promise((resolve, reject) => {server.once('error', reject); server.listen(port, host, () => resolve(undefined));});
    server.headersTimeout = 10000;
    server.requestTimeout = 10000;
    server.keepAliveTimeout = 1000;
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('TCP address required');
    internalOrigin = `http://${host.includes(':') ? '[' + host + ']' : host}:${address.port}`;
    return {origin: internalOrigin, async close() {
        const force = setTimeout(() => server.closeAllConnections(), 5000);
        force.unref();
        try {await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve(undefined)));}
        finally {clearTimeout(force);}
    }};
}

return {startProduction};
}
export const __deps__ = Object.freeze({default:Object.freeze({http:'node:http__default',createHash:'node:crypto__createHash',assetProvider:'Pde_Desk_Web_Assets$'})});
