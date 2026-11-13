import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createDeskRouter} from '../../web/router.mjs';

const root = new URL('../../', import.meta.url);

test('Desk startup and administration do not require legacy raw Monitor elements', async() => {
    const html = await readFile(new URL('tmpl/web/document.html', root), 'utf8');
    const index = await readFile(new URL('tmpl/web/index.html', root), 'utf8');
    const startup = await readFile(new URL('web/desk.mjs', root), 'utf8');

    assert.match(index, /extends "document\.html"/);
    assert.match(html, /href="\/monitor"/);
    assert.doesNotMatch(html, /id="(?:state|refresh)"/);
    assert.match(html, /id="installation"/);
    assert.match(html, /id="public-key"/);
    assert.match(html, /<main id="desk-loading"/);
    assert.match(html, /id="desk-app" hidden/);
    assert.match(html, /JavaScript is required to initialize this Desk/);
    assert.match(html, /import\('\.\/desk-entry\.mjs'\)\.catch/);
    assert.match(html, /Desk browser components could not be loaded/);
    assert.match(html, /local Desk Runtime could not start/);
    assert.match(html, /already owned by another tab or Office/);
    assert.match(html, /desk-owner-view" hidden/);
    assert.match(html, /found and verified/);
    assert.match(html, /owner could not be verified/);
    assert.match(html, /Resource presentation could not start/);
    assert.match(html, /desk-presentation-failure" role="alert"/);
    assert.ok(html.indexOf('id="desk-presentation-failure"') > html.indexOf('</main>\n'),
        'the late-presentation alert is outside the Desk application mount');
    assert.match(html, /complete && kind === 'presentation-late'/);

    assert.doesNotMatch(startup, /requiredElement\('(state|refresh)'\)/);
    assert.doesNotMatch(startup, /stateView|state\.attachments|state\.gates|state\.accesses/);
    assert.match(startup, /function renderInstallationDiagnostics\(\)/);
    assert.match(startup, /details\.textContent = application\.desk\.deskId/);
    assert.match(startup, /publicKey\.value = JSON\.stringify\(application\.desk\.publicJwk\)/);
    assert.match(startup, /requiredElement\('trust-gate'\)\.onclick/);
    assert.match(startup, /requiredElement\('policy'\)\.onclick/);
    assert.match(startup, /async function connectToExistingOwner\(\)/);
    assert.match(startup, /await broker\.discover\(\)/);
    assert.match(startup, /await broker\.ping\(\)/);
    assert.match(startup, /window\.__pdeDeskOwner\?\.\('disconnected'\)/);
    assert.match(startup, /window\.__pdeDeskFail\?\.\('owner-not-found'\)/);
    assert.match(startup, /if \(owner\) \{\s*await connectToExistingOwner\(\);\s*return;/);
});

test('generic Monitor route has a minimal informational view and no legacy controls', async() => {
    const html = await readFile(new URL('tmpl/web/document.html', root), 'utf8');
    const startup = await readFile(new URL('web/desk.mjs', root), 'utf8');
    const view = html.match(/<section data-route-view="\/monitor">([\s\S]*?)<\/section>/)?.[1];

    assert.ok(view, 'the standard Monitor route-view exists');
    assert.match(view, /<h2>Monitor<\/h2>/);
    assert.match(view, /Detailed monitoring is not provided by the generic Desk Web interface\./);
    assert.doesNotMatch(view, /<button|<textarea|<output|Core|snapshot|Invocation|Consumer Access|Policy/);
    assert.doesNotMatch(html, /id="(?:state|refresh)"/);
    assert.doesNotMatch(startup, /JSON\.stringify\(.*snapshot|stateView|state\.attachments|state\.gates|state\.accesses/);
});

test('Resource presentation failure is distinct and does not tear down an initialized Runtime', async() => {
    const html = await readFile(new URL('tmpl/web/document.html', root), 'utf8');
    const startup = await readFile(new URL('web/desk.mjs', root), 'utf8');
    const presentationFailure = startup.match(/startupStage = 'starting Resource presentation';([\s\S]*?)\n    }\n}\n/)?.[1];

    assert.ok(presentationFailure, 'presentation initialization has an isolated failure boundary');
    assert.match(presentationFailure, /deskFailure:'presentation'/);
    assert.doesNotMatch(presentationFailure, /application\??\.close\(/,
        'the operational Desk Runtime is not closed when Resource presentation fails');
    assert.match(startup, /pagehide',[\s\S]*?application\?\.close\(\)/,
        'normal document teardown still closes the Runtime');
    assert.match(startup, /reportInitializationFailure\('rendering Resource route', error\);[\s\S]*?if \(deskReady\) window\.__pdeDeskFail\?\.\('presentation-late'\);[\s\S]*?throw error;/,
        'late route rendering failures are reported while preserving router transition rollback');
    assert.match(html, /desk Runtime, channels, and in-flight work remain active/i);
});

test('generic route rendering shows only the selected Monitor view', async() => {
    const html = await readFile(new URL('tmpl/web/document.html', root), 'utf8');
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
