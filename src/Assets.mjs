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
/** @param {string} url @returns {string} */
function cacheControl(url) {
    if (url === '/pde/desk/img/bg-light.webp' || url === '/pde/desk/img/bg-dark.webp') return 'public, max-age=3600';
    return '';
}
/** Public Node-only asset delivery. Cross-component runtime internals are never imported. */
/** @returns {Pde_Desk_Web_AssetUrlInventory} */
function assetUrls() {
    return new Map([
        ...['formatTime.mjs','menu.mjs','desk-entry.mjs','desk.mjs','deskComponents.mjs','capabilities.mjs','dashboard.mjs','resourceOperation.mjs','diagnostics.mjs','diagnosticsView.mjs','bootstrap.mjs','officeContext.mjs','officeLabels.mjs','readiness.mjs','adminAvailability.mjs','policyEditor.mjs','gateTrust.mjs','pdePages.mjs','pdePageView.mjs','pdeOverviewPage.mjs','pdeAccessPage.mjs','pdeConnectionsPage.mjs','pdeActivityPage.mjs','pdeInstallationPage.mjs','Application.mjs','attachment.mjs','storage.mjs','router.mjs','resource-entry.mjs',
            'runtimeClient.mjs','runtime-worker.mjs','runtime-command-admission.mjs','resource-composition.mjs','document-lifecycle.mjs',
            'desk-config.mjs','desk.css'].map(name => /** @type {[string,URL]} */ (['/pde/desk/' + name, new URL('../web/' + name, import.meta.url)])),
        ...['bg-light.webp','bg-dark.webp','teqcms.ico'].map(name => /** @type {[string,URL]} */ (['/pde/desk/img/' + name,new URL('../web/assets/img/' + name,import.meta.url)])),
        ['/pde/desk/log-console/Writer.mjs',new URL('../web/log-console/Writer.mjs',import.meta.url)],
        ['/pde/desk/runtime-client.mjs',new URL('../web/runtimeClient.mjs',import.meta.url)],
        ...[['diagnostics-view.mjs','diagnosticsView.mjs'],['office-context.mjs','officeContext.mjs'],
            ['admin-availability.mjs','adminAvailability.mjs'],['policy-editor.mjs','policyEditor.mjs'],
            ['gate-trust.mjs','gateTrust.mjs']].map(([alias,name]) =>
            /** @type {[string,URL]} */ (['/pde/desk/' + alias, new URL('../web/' + name, import.meta.url)])),
        ['/pde/desk/src/Application.mjs', new URL('../src/Application.mjs', import.meta.url)],
        ['/pde/src/Routes.mjs', new URL('../src/Routes.mjs', import.meta.url)],
        ...['Application.mjs','attachment.mjs','storage.mjs'].map(name =>
            /** @type {[string,URL]} */ (['/pde/desk/web/' + name, new URL('../web/' + name, import.meta.url)])),
        ['/pde/desk/web/gate-trust.mjs',new URL('../web/gateTrust.mjs',import.meta.url)],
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
        path.endsWith('.ico') ? 'image/x-icon' : path.endsWith('.png') ? 'image/png' : path.endsWith('.webmanifest') ? 'application/manifest+json; charset=utf-8' : 'text/javascript; charset=utf-8'});
    return assets;
}
/** @returns {Promise<Uint8Array>} */
async function bridgeDocument() {
    return readFile(new URL('../tmpl/web/bridge-document.html',import.meta.url));
}

return {assetUrls,bridgeDocument,cacheControl,deliveryAssets,staticSources};
}
export const __deps__ = Object.freeze({default:Object.freeze({readFile:'node:fs/promises__readFile',findPackageJSON:'node:module__findPackageJSON',path:'node:path',fileURLToPath:'node:url__fileURLToPath'})});
