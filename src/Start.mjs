// @ts-check
/** @namespace Pde_Desk_Web_Start @description Starts Desk delivery. */
/** @param {object} deps
 * @param {any} deps.readFile
 * @param {any} deps.createHash
 * @param {any} deps.production
 * @returns {object} */
export default function Start({readFile,createHash,production}) {
/** @param {any} input @returns {Promise<any>} */
async function startDelivery(input) {
    const {application, root, applicationAssets = new Map(), defaultPort = 4060} = input;
    let release = 'unpackaged', assets;
    try {
        const manifest = JSON.parse(await readFile(new URL('release.json', root), 'utf8'));
        if (manifest.application !== application) throw Error('Release application mismatch');
        release = manifest.release;
        assets = new Map();
        for (const [name, digest] of Object.entries(manifest.files)) {
            if (!name.startsWith('browser/')) continue;
            if (!/^browser\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:mjs|js|html)$/.test(name)) throw Error('Invalid browser asset path');
            const body = await readFile(new URL(name, root));
            if (createHash('sha256').update(body).digest('hex') !== digest) throw Error('Packaged asset digest mismatch');
            assets.set(name === 'browser/index.html' ? '/' : '/' + name.slice(8), {body, type: name.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8'});
        }
        if (!assets.has('/')) throw Error('Missing packaged browser entry');
    } catch (error) {if (error.code !== 'ENOENT') throw error;}
    const trustedOfficeOrigins = process.env.TRUSTED_OFFICE_ORIGINS ? JSON.parse(process.env.TRUSTED_OFFICE_ORIGINS) : [];
    const delivery = await production.startProduction({application, release, applicationAssets, assets, trustedOfficeOrigins,
        host: process.env.DELIVERY_HOST ?? '127.0.0.2', port: Number(process.env.DELIVERY_PORT ?? defaultPort),
        publicOrigin: process.env.DELIVERY_ORIGIN});
    console.log(`${application} delivery ${release}: ${delivery.origin}`);
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
        delivery.close().catch(error => {console.error(error); process.exitCode = 1;});
    });
    return delivery;
}

return {startDelivery};
}
export const __deps__ = Object.freeze({default:Object.freeze({readFile:'node:fs/promises__readFile',createHash:'node:crypto__createHash',production:'Pde_Desk_Web_ProductionHost$'})});
