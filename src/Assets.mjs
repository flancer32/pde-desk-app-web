// @ts-check
/** @namespace Pde_Desk_Web_Assets @description Supplies Desk delivery assets. */
/** @param {object} deps
 * @param {typeof import('node:fs/promises').readFile} deps.readFile
 * @param {Function} deps.findPackageJSON
 * @param {typeof import('node:path')} deps.path
 * @param {Function} deps.fileURLToPath
 * @returns {Pde_Desk_Web_Assets} */
export default function Assets({readFile,findPackageJSON,path,fileURLToPath}) {
const ownRoot = path.dirname(fileURLToPath(import.meta.url));
/** @param {string} name @returns {string} */
const packageRoot = name => path.dirname(findPackageJSON(name, import.meta.url));
/** @param {any} sourceFactory
 * @param {object} [options]
 * @param {boolean} [options.cmsOwnsRootDocument]
 * @returns {Array<any>} */
function staticSources(sourceFactory, options = {}) {
    const {cmsOwnsRootDocument = false} = options;
    return [
        ...(!cmsOwnsRootDocument ? [sourceFactory.create({root:path.join(ownRoot, '../web'),prefix:'/',allow:{'.':['.']},defaults:['desk.html']})] : []),
        sourceFactory.create({root:ownRoot,prefix:'/src/',allow:{'.':['.']}}),
        sourceFactory.create({root:path.join(packageRoot('@flancer32/pde-desk-core'),'src'),prefix:'/core/src/',allow:{'.':['.']}}),
        sourceFactory.create({root:path.join(packageRoot('@flancer32/pde-wire'),'src'),prefix:'/wire/src/',allow:{'.':['.']}}),
        sourceFactory.create({root:path.join(packageRoot('@teqfw/di'),'dist'),prefix:'/di/',allow:{'.':['esm.js']}}),
    ];
}
/** Public Node-only asset delivery. Cross-component runtime internals are never imported. */
/** @returns {Pde_Desk_Web_AssetUrlInventory} */
function assetUrls() {
    return new Map([
        ['/', new URL('../web/desk.html', import.meta.url)],
        ...['desk-entry.mjs','desk.mjs','admin-availability.mjs','resource-settings-mount.mjs','trust-view.mjs','gate-trust.mjs','Application.mjs','attachment.mjs','storage.mjs','router.mjs','presentation.mjs',
            'owner-broker.mjs','owner-broker-worker.mjs',
            'desk-config.mjs','resource-application.mjs','desk.css'].map(name => /** @type {[string,URL]} */ (['/' + name, new URL('../web/' + name, import.meta.url)])),
        ['/src/Application.mjs', new URL('../src/Application.mjs', import.meta.url)],
        ['/web/Application.mjs', new URL('../web/Application.mjs', import.meta.url)],
        ['/web/attachment.mjs', new URL('../web/attachment.mjs', import.meta.url)],
        ['/web/storage.mjs', new URL('../web/storage.mjs', import.meta.url)],
        ['/echo.mjs', new URL('../web/echo.mjs', import.meta.url)],
        ['/echo-definition.mjs', new URL('../web/echo-definition.mjs', import.meta.url)],
        ['/lib/echo.mjs', new URL('../web/echo.mjs', import.meta.url)],
        ['/lib/echo-definition.mjs', new URL('../web/echo-definition.mjs', import.meta.url)],
        ['/di/esm.js', new URL('../dist/esm.js', import.meta.resolve('@teqfw/di'))],
    ]);
}
/** @param {any} [applicationAssets] @returns {Promise<any>} */
async function deliveryAssets(applicationAssets = new Map()) {
    const urls = assetUrls();
    for (const [path, file] of applicationAssets) {
        if (!['/resource-application.mjs','/resource.mjs','/definition.mjs','/avatar.webp',
            '/application.css','/application-mark.png'].includes(path) && !/^\/resource\/[A-Za-z]+\.mjs$/.test(path)) throw Error('Unsupported Resource asset');
        urls.set(path, file);
    }
    const assets = new Map();
    for (const [path, file] of urls) assets.set(path, {body:await readFile(file), type:path === '/' ? 'text/html; charset=utf-8' :
        path.endsWith('.css') ? 'text/css; charset=utf-8' : path.endsWith('.webp') ? 'image/webp' :
            path.endsWith('.png') ? 'image/png' : 'text/javascript; charset=utf-8'});
    return assets;
}

return {assetUrls,deliveryAssets,staticSources};
}
export const __deps__ = Object.freeze({default:Object.freeze({readFile:'node:fs/promises__readFile',findPackageJSON:'node:module__findPackageJSON',path:'node:path',fileURLToPath:'node:url__fileURLToPath'})});
