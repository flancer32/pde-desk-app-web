// @ts-check
/** @namespace Pde_Desk_Web_Assets @description Supplies Desk delivery assets. */
/** @param {{readFile:typeof import('node:fs/promises').readFile}} deps */
export default function Assets({readFile}) {
/** Public Node-only asset delivery. Cross-component runtime internals are never imported. */
function assetUrls() {
    return new Map([
        ['/', new URL('../web/desk.html', import.meta.url)],
        ...['desk.mjs','application.mjs','attachment.mjs','storage.mjs','router.mjs','presentation.mjs',
            'desk-config.mjs','resource-application.mjs','desk.css'].map(name => /** @type {[string,URL]} */ (['/' + name, new URL('../web/' + name, import.meta.url)])),
        ['/src/Application.mjs', new URL('../src/Application.mjs', import.meta.url)],
        ['/web/application.mjs', new URL('../web/application.mjs', import.meta.url)],
        ['/web/attachment.mjs', new URL('../web/attachment.mjs', import.meta.url)],
        ['/web/storage.mjs', new URL('../web/storage.mjs', import.meta.url)],
        ['/echo.mjs', new URL('../web/echo.mjs', import.meta.url)],
        ['/echo-definition.mjs', new URL('../web/echo-definition.mjs', import.meta.url)],
        ['/lib/echo.mjs', new URL('../web/echo.mjs', import.meta.url)],
        ['/lib/echo-definition.mjs', new URL('../web/echo-definition.mjs', import.meta.url)],
        ['/core.mjs', new URL(import.meta.resolve('@flancer32/pde-desk-core'))],
        ['/wire.mjs', new URL(import.meta.resolve('@flancer32/pde-wire'))],
        ['/teqfw-di.mjs', new URL('../dist/esm.js', import.meta.resolve('@teqfw/di'))],
    ]);
}
async function deliveryAssets(applicationAssets = new Map()) {
    const urls = assetUrls();
    for (const [path, file] of applicationAssets) {
        if (!['/resource-application.mjs','/resource.mjs','/definition.mjs','/avatar.webp'].includes(path) && !/^\/resource\/[A-Za-z]+\.mjs$/.test(path)) throw Error('Unsupported Resource asset');
        urls.set(path, file);
    }
    const assets = new Map();
    for (const [path, file] of urls) assets.set(path, {body:await readFile(file), type:path === '/' ? 'text/html; charset=utf-8' :
        path.endsWith('.css') ? 'text/css; charset=utf-8' : path.endsWith('.webp') ? 'image/webp' : 'text/javascript; charset=utf-8'});
    return assets;
}

return {assetUrls,deliveryAssets};
}
export const __deps__ = Object.freeze({default:Object.freeze({readFile:'node:fs/promises__readFile'})});
