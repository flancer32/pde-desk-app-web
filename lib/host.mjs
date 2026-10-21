import http from 'node:http';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {wireAssets} from '@flancer32/pde-wire/delivery/browser-assets';
import {assetUrls} from './assets.mjs';
export async function startDesk({port = 0, config, applicationAssets = new Map()}) {
    let origin;
    const assets = await wireAssets();
    for (const [url, file] of assetUrls()) assets.set(url, {body: await readFile(file), type: url === '/' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8'});
    for (const [url, file] of applicationAssets) {
        if (!/^\/(?:application|resource|definition)\.mjs$/.test(url)) throw Error('Unsupported application asset');
        assets.set(url, {body: await readFile(file), type: 'text/javascript; charset=utf-8'});
    }
    assets.set('/desk-config.mjs', {body: 'export default ' + JSON.stringify(config), type: 'text/javascript; charset=utf-8'});
    const html = await readFile(new URL('../web/desk.html', import.meta.url));
    const map = html.toString().match(/<script type="importmap">([^<]+)<\/script>/)[1];
    const mapHash = createHash('sha256').update(map).digest('base64');
    assets.set('/', {body: html, type: 'text/html; charset=utf-8'});
    const server = http.createServer((req, res) => {
        res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', `default-src 'none'; script-src 'self' 'sha256-${mapHash}'; connect-src 'self'; frame-ancestors ${config.officeOrigin}; base-uri 'none'; form-action 'none'`);
        if (`http://${req.headers.host}` !== origin || req.method !== 'GET') { res.writeHead(403); return res.end(); }
        const asset = req.url === '/config' ? {body: JSON.stringify(config), type: 'application/json'} : assets.get(req.url);
        if (!asset) { res.writeHead(404); return res.end(); }
        res.writeHead(200, {'Content-Type': asset.type}); res.end(asset.body);
    });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.2', () => resolve(undefined)); });
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('TCP address required');
    origin = `http://127.0.0.2:${address.port}`;
    if (origin === config.officeOrigin) { server.close(); throw Error('Desk must have a separate origin'); }
    return {origin, async close() { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }};
}
