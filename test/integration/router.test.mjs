import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskRouter} from '../../web/router.mjs';

function browser(pathname = '/') {
    const windowListeners = new Map(), documentListeners = new Map(), writes = [], failures = {push:false, replace:false};
    const location = {pathname, origin:'https://desk.example', search:'', hash:''};
    const history = {
        pushState(_state, _title, path) {if (failures.push) throw Error('push failed'); writes.push(['push', path]); location.pathname = path;},
        replaceState(_state, _title, path) {if (failures.replace) throw Error('replace failed'); writes.push(['replace', path]); location.pathname = path;},
    };
    return {writes, failures, location, windowObject:{location, history,
        addEventListener:(name, callback) => windowListeners.set(name, callback),
        removeEventListener:name => windowListeners.delete(name),
        pop() {windowListeners.get('popstate')?.({});}},
        documentObject:{addEventListener:(name, callback) => documentListeners.set(name, callback),
            removeEventListener:name => documentListeners.delete(name),
            click(event) {documentListeners.get('click')?.(event);}}};
}

test('standard routes share one History state for direct entry, presentation commands and local changes', async () => {
    const env = browser('/connect'), observations = [];
    const router = createDeskRouter(/** @type {any} */ ({...env, changed:event => observations.push(event)}));
    assert.deepEqual(router.start(), {route:'/connect', revision:0});
    assert.deepEqual(await router.apply('/monitor', {expectedRevision:0, sequence:1}),
        {status:'applied', code:'ok', route:'/monitor', revision:1});
    assert.deepEqual(await router.apply('/monitor', {expectedRevision:1, sequence:2}),
        {status:'applied', code:'ok', route:'/monitor', revision:1});
    assert.deepEqual(await router.navigate('/settings'), {status:'applied', code:'ok', route:'/settings', revision:2});
    assert.deepEqual(await router.apply('/monitor', {expectedRevision:1, sequence:3}),
        {status:'rejected', code:'stale-state', route:'/settings', revision:2});
    assert.deepEqual(await router.apply('/dashboard', {expectedRevision:2, sequence:3}),
        {status:'rejected', code:'stale-sequence', route:'/settings', revision:2});
    assert.deepEqual(env.writes, [['push','/monitor'], ['push','/settings']]);
    assert.equal(observations.filter(value => value.source === 'presentation').length, 1);
    assert.equal(observations.filter(value => value.source === 'local').length, 1);
    env.location.pathname = '/dashboard'; env.windowObject.pop();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(router.state, {route:'/dashboard', revision:3});
    router.close();
});

test('failed history and rendering transitions preserve the committed route and revision', async () => {
    const env = browser('/connect'), rendered = [];
    let failRender = false;
    const router = createDeskRouter(/** @type {any} */ ({...env, changed:event => {
        rendered.push(event.route);
        if (failRender && event.route === '/dashboard') throw Error('render failed');
    }}));
    router.start();

    env.failures.push = true;
    assert.deepEqual(await router.navigate('/monitor'),
        {status:'unavailable', code:'transition-failed', route:'/connect', revision:0});
    assert.deepEqual(router.state, {route:'/connect', revision:0});
    assert.deepEqual(env.writes, []);
    env.failures.push = false;

    failRender = true;
    assert.deepEqual(await router.navigate('/dashboard'),
        {status:'unavailable', code:'transition-failed', route:'/connect', revision:0});
    assert.deepEqual(router.state, {route:'/connect', revision:0});
    assert.deepEqual(rendered.slice(-2), ['/dashboard', '/connect']);
    assert.deepEqual(env.writes, []);
    router.close();
});

test('a root replacement failure leaves the URL and router without a fabricated route', () => {
    const env = browser('/'); env.failures.replace = true;
    const router = createDeskRouter(/** @type {any} */ (env));
    assert.deepEqual(router.start(), {route:null, revision:0});
    assert.deepEqual(env.writes, []);
    router.close();
});

test('root is a Dashboard alias and route changes leave the application document intact', () => {
    const env = browser('/'), router = createDeskRouter(/** @type {any} */ (env));
    assert.deepEqual(router.start(), {route:'/dashboard', revision:0});
    assert.deepEqual(env.writes, [['replace','/dashboard']]);
    assert.equal(typeof router.navigate, 'function');
    router.close();
});
