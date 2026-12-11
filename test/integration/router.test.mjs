import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeskRouter} from '../../web/router.mjs';

function browser(pathname = '/',hash='') {
    const windowListeners = new Map(), documentListeners = new Map();
    /** @type {any[]} */ const writes=[];
    const failures = {push:false, replace:false};
    const location = {pathname, origin:'https://desk.example', hash};
    const history = {
        pushState(/** @type {any} */ _state,/** @type {any} */ _title,/** @type {string} */ path) {if (failures.push) throw Error('push failed'); writes.push(['push', path]); location.pathname = path.split('#')[0]; location.hash=path.includes('#')?`#${path.split('#').slice(1).join('#')}`:'';},
        replaceState(/** @type {any} */ _state,/** @type {any} */ _title,/** @type {string} */ path) {if (failures.replace) throw Error('replace failed'); writes.push(['replace', path]); location.pathname = path.split('#')[0]; location.hash=path.includes('#')?`#${path.split('#').slice(1).join('#')}`:'';},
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
    const env = browser('/pde/access');
    /** @type {any[]} */ const observations=[];
    const router = createDeskRouter(/** @type {any} */ ({...env, changed:(/** @type {any} */ event) => observations.push(event)}));
    assert.deepEqual(router.start(), {route:'/pde/access', revision:0});
    assert.deepEqual(await router.navigate('/pde/connections'),
        {status:'applied', code:'ok', route:'/pde/connections', revision:1});
    assert.deepEqual(await router.navigate('/pde/connections'),
        {status:'applied', code:'ok', route:'/pde/connections', revision:1});
    assert.deepEqual(await router.navigate('/pde/activity'), {status:'applied', code:'ok', route:'/pde/activity', revision:2});
    assert.deepEqual(env.writes, [['push','/pde/connections'], ['push','/pde/activity']]);
    assert.equal(observations.filter(value => value.source === 'local').length, 2);
    assert.equal('apply' in router, false);
    env.location.pathname = '/pde/installation'; env.windowObject.pop();
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(router.state, {route:'/pde/installation', revision:3});
    router.close();
});
test('failed history and rendering transitions preserve the committed route and revision', async () => {
    const env = browser('/pde/access');
    /** @type {any[]} */ const rendered=[];
    let failRender = false;
    const router = createDeskRouter(/** @type {any} */ ({...env, changed:(/** @type {any} */ event) => {
        rendered.push(event.route);
        if (failRender && event.route === '/pde/activity') throw Error('render failed');
    }}));
    router.start();

    env.failures.push = true;
    assert.deepEqual(await router.navigate('/pde/connections'),
        {status:'unavailable', code:'transition-failed', route:'/pde/access', revision:0});
    assert.deepEqual(router.state, {route:'/pde/access', revision:0});
    assert.deepEqual(env.writes, []);
    env.failures.push = false;

    failRender = true;
    assert.deepEqual(await router.navigate('/pde/activity'),
        {status:'unavailable', code:'transition-failed', route:'/pde/access', revision:0});
    assert.deepEqual(router.state, {route:'/pde/access', revision:0});
    assert.deepEqual(rendered.slice(-2), ['/pde/activity', '/pde/access']);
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

test('Office URL fragment survives standalone SPA route changes and history recovery',async()=>{
    const office='123e4567-e89b-42d3-a456-426614174000';
    const env=browser('/pde/access',`#office=${office}`),router=createDeskRouter(/** @type {any} */ (env));
    router.start();
    await router.navigate('/pde/connections');
    assert.deepEqual(env.writes,[['push',`/pde/connections#office=${office}`]]);
    env.location.pathname='/pde/activity';env.windowObject.pop();await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(router.state,{route:'/pde/activity',revision:2});
    router.close();
});

test('unsaved Access edits can cancel route navigation before history changes',async()=>{
    const env=browser('/pde/access');
    let allow=false;
    const router=createDeskRouter(/** @type {any} */ ({...env,beforeNavigate:()=>allow}));
    router.start();
    assert.deepEqual(await router.navigate('/pde/connections'),
        {status:'rejected',code:'unsaved-changes',route:'/pde/access',revision:0});
    assert.deepEqual(env.writes,[]);
    allow=true;
    assert.deepEqual(await router.navigate('/pde/connections'),
        {status:'applied',code:'ok',route:'/pde/connections',revision:1});
    router.close();
});
