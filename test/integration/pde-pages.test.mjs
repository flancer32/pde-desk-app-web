// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContainer} from '../Runtime.mjs';

const root = new URL('../../', import.meta.url);

test('Desk Web ships a reusable common-page presenter and package-owned template', async() => {
    const source = await readFile(new URL('web/pdePages.mjs', root), 'utf8');
    const template = await readFile(new URL('tmpl/web/pages.html', root), 'utf8');
    for (const route of ['/pde/about', '/pde/dashboard', '/pde/connect', '/pde/settings', '/pde/monitor']) {
        assert.ok(source.includes(route), `presenter includes ${route}`);
        assert.ok(template.includes(route), `template includes ${route}`);
    }
    assert.match(source, /mountPolicyEditor/);
    assert.match(source, /mountDiagnostics/);
    assert.match(source, /readLocalInstallation/);
    assert.match(source, /templateRoot/);
    assert.match(template, /data-pde-page/);
    assert.doesNotMatch(source, /\/own\//, 'common pages do not load Resource assets');
});

test('a Desk can mount and switch all five common pages alongside its Resource entry', async() => {
    const diContainer = createContainer();
    const mountPdePages = await diContainer.get('Pde_Desk_Web_Browser_pdePages__mountPdePages');
    class Element {
        children = [];
        attributes = {};
        listeners = new Map();
        hidden = false;
        textContent = '';
        value = '';
        disabled = false;
        append(...items) {this.children.push(...items);}
        replaceChildren(...items) {this.children = [...items];}
        setAttribute(name, value) {this.attributes[name] = value;}
        querySelector(selector) {
            if (selector !== '[data-pde-status]') return null;
            return this.children.find(item => item instanceof Element && 'data-pde-status' in item.attributes) ?? null;
        }
        addEventListener(name, callback) {this.listeners.set(name, callback);}
    }
    const document = {createElement:() => new Element(), createTextNode:text => ({textContent:text}),
        defaultView:{location:{origin:'https://desk.example'}}};
    const container = new Element();
    const resourceRoot = new Element();
    const capabilities = {
        readLocalInstallation:async() => ({status:'available',observedAt:'2026-12-03T00:00:00Z',installation:{id:'desk'},
            attachments:[],trustedGates:[],operations:[]}),
        mountPolicyEditor:() => ({ready:Promise.resolve()}),
        mountDiagnostics:() => ({refresh:async() => ({status:'empty',count:0})}),
        approveGateKey:async() => ({status:'cancelled'}), resetDeskInstallation:async() => {},
        removeGateTrust:async() => {}, removeOfficeAttachment:async() => {},
    };
    const pages = mountPdePages({document,container,capabilities,resource:{name:'Example Resource'},resourceRoot});
    await pages.ready;
    const root = container.children[0];
    const nav = root.children[1], main = root.children[2];
    assert.deepEqual(nav.children.map(link => link.attributes.href),
        ['/pde/about','/pde/dashboard','/pde/connect','/pde/settings','/pde/monitor']);
    for (const route of ['/pde/about','/pde/dashboard','/pde/connect','/pde/settings','/pde/monitor']) {
        pages.render({route});
        assert.equal(resourceRoot.hidden, true);
        assert.deepEqual(main.children.map(section => section.hidden),
            ['/pde/about','/pde/dashboard','/pde/connect','/pde/settings','/pde/monitor'].map(path => path !== route));
    }
    pages.render({route:null});
    assert.ok(main.children.every(section => section.hidden), 'Resource entry is outside the PDE page views');
    assert.equal(resourceRoot.hidden, false, 'the Resource entry is shown at its root route');
});
