import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskRouter} from '../../web/router.mjs';

function browser(pathname = '/',search='') {
    const windowListeners = new Map(), documentListeners = new Map();
    /** @type {any[]} */ const writes=[];
    const failures = {push:false, replace:false};
    const location = {pathname, origin:'https://desk.example', search, hash:''};
    const history = {
        pushState(/** @type {any} */ _state,/** @type {any} */ _title,/** @type {string} */ path) {if (failures.push) throw Error('push failed'); writes.push(['push', path]); location.pathname = path;},
        replaceState(/** @type {any} */ _state,/** @type {any} */ _title,/** @type {string} */ path) {if (failures.replace) throw Error('replace failed'); writes.push(['replace', path]); location.pathname = path;},
    };
    return {writes, failures, location, windowObject:{location, history,
        addEventListener:(/** @type {string} */ name,/** @type {any} */ callback) => windowListeners.set(name, callback),
        removeEventListener:(/** @type {string} */ name) => windowListeners.delete(name),
        pop() {windowListeners.get('popstate')?.({});}},
        documentObject:{addEventListener:(/** @type {string} */ name,/** @type {any} */ callback) => documentListeners.set(name, callback),
            removeEventListener:(/** @type {string} */ name) => documentListeners.delete(name),
            click(/** @type {any} */ event) {documentListeners.get('click')?.(event);}}};
}

test('standard routes share one History state for direct entry and local changes', async () => {
    const env = browser('/pde/connect');
    /** @type {any[]} */ const observations=[];
    const router = createDeskRouter(/** @type {any} */ ({...env, changed:(/** @type {any} */ event) => observations.push(event)}));
    assert.deepEqual(router.start(), {route:'/pde/connect', revision:0});
    assert.deepEqual(await router.navigate('/pde/monitor'),
        {status:'applied', code:'ok', route:'/pde/monitor', revision:1});
    assert.deepEqual(await router.navigate('/pde/monitor'),
        {status:'applied', code:'ok', route:'/pde/monitor', revision:1});
    assert.deepEqual(await router.navigate('/pde/settings'), {status:'applied', code:'ok', route:'/pde/settings', revision:2});
    assert.deepEqual(env.writes, [['push','/pde/monitor'], ['push','/pde/settings']]);
    assert.equal(observations.filter(value => value.source === 'local').length, 2);
    assert.equal('apply' in router, false);
    env.location.pathname = '/pde/dashboard'; env.windowObject.pop();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(router.state, {route:'/pde/dashboard', revision:3});
    router.close();
});

test('failed history and rendering transitions preserve the committed route and revision', async () => {
    const env = browser('/pde/connect');
    /** @type {any[]} */ const rendered=[];
    let failRender = false;
    const router = createDeskRouter(/** @type {any} */ ({...env, changed:(/** @type {any} */ event) => {
        rendered.push(event.route);
        if (failRender && event.route === '/pde/dashboard') throw Error('render failed');
    }}));
    router.start();

    env.failures.push = true;
    assert.deepEqual(await router.navigate('/pde/monitor'),
        {status:'unavailable', code:'transition-failed', route:'/pde/connect', revision:0});
    assert.deepEqual(router.state, {route:'/pde/connect', revision:0});
    assert.deepEqual(env.writes, []);
    env.failures.push = false;

    failRender = true;
    assert.deepEqual(await router.navigate('/pde/dashboard'),
        {status:'unavailable', code:'transition-failed', route:'/pde/connect', revision:0});
    assert.deepEqual(router.state, {route:'/pde/connect', revision:0});
    assert.deepEqual(rendered.slice(-2), ['/pde/dashboard', '/pde/connect']);
    assert.deepEqual(env.writes, []);
    router.close();
});

test('the Resource root remains outside the common PDE route namespace', () => {
    const env = browser('/');
    const router = createDeskRouter(/** @type {any} */ (env));
    assert.deepEqual(router.start(), {route:null, revision:0});
    assert.deepEqual(env.writes, []);
    router.close();
});

test('common route changes leave the application document intact', () => {
    const env = browser('/'), router = createDeskRouter(/** @type {any} */ (env));
    assert.deepEqual(router.start(), {route:null, revision:0});
    assert.deepEqual(env.writes, []);
    assert.equal(typeof router.navigate, 'function');
    router.close();
});

test('Office URL selection survives standalone SPA route changes and history recovery',async()=>{
    const office='123e4567-e89b-42d3-a456-426614174000';
    const env=browser('/pde/connect',`?office=${office}`),router=createDeskRouter(/** @type {any} */ (env));
    router.start();
    await router.navigate('/pde/settings');
    assert.deepEqual(env.writes,[['push',`/pde/settings?office=${office}`]]);
    env.location.pathname='/pde/about';env.windowObject.pop();await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(router.state,{route:'/pde/about',revision:2});
    router.close();
});
