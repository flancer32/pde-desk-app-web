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
/** @param {any} sourceFactory @returns {Array<any>} */
function staticSources(sourceFactory) {
    return [
        sourceFactory.create({root:ownRoot,prefix:'/pde/desk/src/',allow:{'.':['.']}}),
        sourceFactory.create({root:path.join(packageRoot('@flancer32/pde-desk-core'),'src'),prefix:'/pde/desk/core/src/',allow:{'.':['.']}}),
        sourceFactory.create({root:path.join(packageRoot('@flancer32/pde-wire'),'src'),prefix:'/pde/desk/wire/src/',allow:{'.':['.']}}),
        sourceFactory.create({root:path.join(packageRoot('@teqfw/log'),'src'),prefix:'/pde/desk/log/',allow:{'.':['.']}}),
        sourceFactory.create({root:path.join(packageRoot('@teqfw/di'),'dist'),prefix:'/pde/desk/di/',allow:{'.':['esm.js']}}),
    ];
}
/** Public Node-only asset delivery. Cross-component runtime internals are never imported. */
/** @returns {Pde_Desk_Web_AssetUrlInventory} */
function assetUrls() {
    return new Map([
        ...['desk-entry.mjs','desk.mjs','capabilities.mjs','dashboard.mjs','diagnostics.mjs','diagnostics-view.mjs','bootstrap.mjs','office-context.mjs','readiness.mjs','admin-availability.mjs','policy-editor.mjs','resource-settings-mount.mjs','gate-trust.mjs','pdePages.mjs','Application.mjs','attachment.mjs','storage.mjs','router.mjs',
            'runtime-client.mjs','runtime-worker.mjs','default-exposition.mjs','runtime-command-admission.mjs','resource-composition.mjs','document-lifecycle.mjs',
            'desk-config.mjs','desk.css'].map(name => /** @type {[string,URL]} */ (['/pde/desk/' + name, new URL('../web/' + name, import.meta.url)])),
        ['/pde/desk/log-console/Writer.mjs',new URL('../web/log-console/Writer.mjs',import.meta.url)],
        ['/pde/desk/src/Application.mjs', new URL('../src/Application.mjs', import.meta.url)],
        ...['Application.mjs','attachment.mjs','storage.mjs','gate-trust.mjs'].map(name =>
            /** @type {[string,URL]} */ (['/pde/desk/web/' + name, new URL('../web/' + name, import.meta.url)])),
        ['/pde/desk/di/esm.js', new URL('../dist/esm.js', import.meta.resolve('@teqfw/di'))],
    ]);
}
/** @param {any} [applicationAssets] @returns {Promise<any>} */
async function deliveryAssets(applicationAssets = new Map()) {
    const urls = assetUrls();
    for (const [path, file] of applicationAssets) {
        if (!['/own/application.mjs','/own/resource.mjs','/own/definition.mjs','/own/avatar.webp',
            '/own/application.css','/own/application-mark.png','/own/application-icon-192.png','/own/manifest.webmanifest'].includes(path) &&
            !/^\/own\/resource\/[A-Za-z]+\.(?:mjs|wasm)$/.test(path)) throw Error('Unsupported Resource asset');
        urls.set(path, file);
    }
    const assets = new Map();
    for (const [path, file] of urls) assets.set(path, {body:await readFile(file), type:
        path.endsWith('.css') ? 'text/css; charset=utf-8' : path.endsWith('.webp') ? 'image/webp' : path.endsWith('.wasm') ? 'application/wasm' :
        path.endsWith('.png') ? 'image/png' : path.endsWith('.webmanifest') ? 'application/manifest+json; charset=utf-8' : 'text/javascript; charset=utf-8'});
    return assets;
}

return {assetUrls,deliveryAssets,staticSources};
}
export const __deps__ = Object.freeze({default:Object.freeze({readFile:'node:fs/promises__readFile',findPackageJSON:'node:module__findPackageJSON',path:'node:path',fileURLToPath:'node:url__fileURLToPath'})});
