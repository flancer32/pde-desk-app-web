import {readFile} from 'node:fs/promises';
import {wireAssets} from '@flancer32/pde-wire/delivery/browser-assets';
// Closed public delivery inventory; Node-only composition never enters browser modules.
export function assetUrls() {
    return new Map([
        ['/', new URL('../web/desk.html', import.meta.url)],
        ['/desk-config.mjs', new URL('../web/desk-config.mjs', import.meta.url)],
        ['/connection.mjs', new URL('../web/connection.mjs', import.meta.url)],
        ['/router.mjs', new URL('../web/router.mjs', import.meta.url)],
        ['/presentation.mjs', new URL('../web/presentation.mjs', import.meta.url)],
        ['/desk-app.css', new URL('../web/desk-app.css', import.meta.url)],
        ['/desk.mjs', new URL('../web/desk.mjs', import.meta.url)],
        ['/clock.mjs', new URL('../web/clock.mjs', import.meta.url)],
        ['/browser-security.mjs', new URL('../web/browser-security.mjs', import.meta.url)],
        ['/application.mjs', new URL('../web/application.mjs', import.meta.url)],
        ['/desk-ui.mjs', new URL('../web/desk-ui.mjs', import.meta.url)],
        ['/session.mjs', new URL('../web/session.mjs', import.meta.url)],
        ['/echo.mjs', new URL('./echo.mjs', import.meta.url)],
        ['/echo-definition.mjs', new URL('./echo-definition.mjs', import.meta.url)],
        ['/channel.mjs', new URL(import.meta.resolve('@flancer32/pde-desk-rt-web/channel'))],
        ['/identity.mjs', new URL(import.meta.resolve('@flancer32/pde-desk-rt-web/identity'))],
        ['/mounts.mjs', new URL(import.meta.resolve('@flancer32/pde-desk-rt-web/mounts'))],
        ['/desk-core.mjs', new URL(import.meta.resolve('@flancer32/pde-desk-core/session'))],
        ['/document-clock.mjs', new URL(import.meta.resolve('@flancer32/pde-desk-rt-web/clock'))],
        ['/browser-codec.mjs', new URL(import.meta.resolve('@flancer32/pde-office-rt-web/codec'))],
    ]);
}

export async function deliveryAssets(applicationAssets = new Map()) {
    const assets = await wireAssets();
    for (const [url, file] of assetUrls()) assets.set(url, {body: await readFile(file), type: url === '/' ? 'text/html; charset=utf-8' :
        url.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8'});
    for (const [url, file] of applicationAssets) {
        if (!/^\/(?:application|resource|definition)\.mjs$/.test(url) && url !== '/avatar.webp') throw Error('Unsupported application asset');
        assets.set(url, {body: await readFile(file), type: url === '/avatar.webp' ? 'image/webp' : 'text/javascript; charset=utf-8'});
    }
    return assets;
}
