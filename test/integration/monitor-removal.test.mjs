import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createDeskRouter} from '../../web/router.mjs';

const root = new URL('../../', import.meta.url);

test('Desk startup and administration do not require legacy raw Monitor elements', async() => {
    const html = await readFile(new URL('tmpl/web/index.html', root), 'utf8');
    const startup = await readFile(new URL('web/desk.mjs', root), 'utf8');

    assert.match(html, /href="\/monitor"/);
    assert.doesNotMatch(html, /id="(?:state|refresh)"/);
    assert.match(html, /id="installation"/);
    assert.match(html, /id="public-key"/);

    assert.doesNotMatch(startup, /requiredElement\('(state|refresh)'\)/);
    assert.doesNotMatch(startup, /stateView|state\.attachments|state\.gates|state\.accesses/);
    assert.match(startup, /function renderInstallationDiagnostics\(\)/);
    assert.match(startup, /details\.textContent = application\.desk\.deskId/);
    assert.match(startup, /publicKey\.value = JSON\.stringify\(application\.desk\.publicJwk\)/);
    assert.match(startup, /requiredElement\('trust-gate'\)\.onclick/);
    assert.match(startup, /requiredElement\('policy'\)\.onclick/);
});

test('generic Monitor route has a minimal informational view and no legacy controls', async() => {
    const html = await readFile(new URL('tmpl/web/index.html', root), 'utf8');
    const startup = await readFile(new URL('web/desk.mjs', root), 'utf8');
    const view = html.match(/<section data-route-view="\/monitor">([\s\S]*?)<\/section>/)?.[1];

    assert.ok(view, 'the standard Monitor route-view exists');
    assert.match(view, /<h2>Monitor<\/h2>/);
    assert.match(view, /Detailed monitoring is not provided by the generic Desk Web interface\./);
    assert.doesNotMatch(view, /<button|<textarea|<output|Core|snapshot|Invocation|Consumer Access|Policy/);
    assert.doesNotMatch(html, /id="(?:state|refresh)"/);
    assert.doesNotMatch(startup, /JSON\.stringify\(.*snapshot|stateView|state\.attachments|state\.gates|state\.accesses/);
});

test('generic route rendering shows only the selected Monitor view', async() => {
    const html = await readFile(new URL('tmpl/web/index.html', root), 'utf8');
    const paths = [...html.matchAll(/<section data-route-view="([^"]+)"/g)].map(match => match[1]);
    const views = Object.fromEntries(paths.map(path => [path, {hidden:false, dataset:{routeView:path}}]));
    /** @type {(string|null)[]} */ const rendered = [];
    const location = {pathname:'/about', origin:'https://desk.example', search:'', hash:''};
    const windowObject = {
        location,
        history:{
            /** @param {any} _state @param {string} _title @param {string} path */
            pushState(_state, _title, path) {location.pathname = path;},
            /** @param {any} _state @param {string} _title @param {string} path */
            replaceState(_state, _title, path) {location.pathname = path;},
        },
        addEventListener() {}, removeEventListener() {},
    };
    const documentObject = {addEventListener() {}, removeEventListener() {}};
    const router = createDeskRouter(/** @type {any} */ ({
        windowObject,
        documentObject,
        /** @param {{route:string|null}} event */
        changed({route}) {
            for (const view of Object.values(views)) view.hidden = view.dataset.routeView !== route;
            rendered.push(route);
        },
    }));

    router.start();
    assert.equal(views['/monitor'].hidden, true);
    assert.deepEqual(await router.navigate('/monitor'), {
        status:'applied', code:'ok', route:'/monitor', revision:1,
    });
    assert.equal(views['/monitor'].hidden, false);
    assert.equal(Object.values(views).filter(view => !view.hidden).length, 1);
    assert.deepEqual(rendered, ['/about', '/monitor']);
    router.close();
});
