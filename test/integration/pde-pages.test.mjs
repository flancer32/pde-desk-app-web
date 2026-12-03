// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as fsPromises from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Container from '@teqfw/di';
import mustache from 'mustache';
import nunjucks from 'nunjucks';
import {readFile} from 'node:fs/promises';
import {createContainer} from '../Runtime.mjs';

const root = new URL('../../', import.meta.url);
const packageName = '@flancer32/pde-desk-app-web';

async function createTemplateRenderer(t) {
    const applicationRoot = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'pde-desk-pages-'));
    t.after(() => fsPromises.rm(applicationRoot, {recursive:true, force:true}));
    const packageTemplates = path.resolve(import.meta.dirname, '../..', 'tmpl/web');
    const installedTemplates = path.join(applicationRoot, 'node_modules', packageName, 'tmpl/web');
    await fsPromises.mkdir(path.dirname(installedTemplates), {recursive:true});
    await fsPromises.cp(packageTemplates, installedTemplates, {recursive:true});

    const container = new Container({namespaces:[{
        prefix:'Fl32_Tmpl_', target:path.resolve('node_modules/@flancer32/teq-tmpl/src'), defaultExt:'.js',
    }]});
    container.enableTestMode();
    container.register('TeqFw_Cfg_Reader$', {get:() => ({})});
    container.register('TeqFw_Cli_Config$', {applicationRoot});
    container.register('TeqFw_Log_Provider$', {forSource:() => ({trace() {}, error() {}})});
    container.register('node:fs', {existsSync:fs.existsSync, realpathSync:fs.realpathSync});
    container.register('node:fs/promises', {readFile:fsPromises.readFile});
    container.register('node:path', {...path});
    container.register('npm:nunjucks', {...nunjucks});
    container.register('npm:mustache', {...mustache});
    container.register('Fl32_Tmpl_Back_Api_Engine$', {async render({template, data, options}) {
        const target = options?.target;
        const roots = [path.join(applicationRoot, 'tmpl/adapt', target.pkg, target.type),
            path.join(applicationRoot, 'node_modules', target.pkg, 'tmpl', target.type)];
        try {
            const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(roots), {autoescape:true});
            return {resultCode:'SUCCESS',content:env.renderString(template, data)};
        } catch {return {resultCode:'UNKNOWN_ERROR',content:null};}
    }});
    return {
        applicationRoot,
        render:await container.get('Fl32_Tmpl_Back_Service_Render_Web$'),
    };
}

async function writePagesAdaptation(applicationRoot) {
    const adaptation = path.join(applicationRoot, 'tmpl/adapt', packageName, 'web/pages.html');
    await fsPromises.mkdir(path.dirname(adaptation), {recursive:true});
    const pages = await readFile(new URL('tmpl/web/pages.html', root), 'utf8');
    await fsPromises.writeFile(adaptation, pages.replace('<div class="pde-pages"',
        '<div class="pde-pages" data-host-template="host-pages-adaptation"'));
}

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
    assert.doesNotMatch(source, /if\s*\(!templateRoot\)/, 'there is no JavaScript-generated page structure fallback');
    assert.match(template, /data-pde-page/);
    assert.doesNotMatch(source, /\/own\//, 'common pages do not load Resource assets');
});

test('a Desk can mount and switch all five common pages alongside its Resource entry', async() => {
    const diContainer = createContainer();
    const mountPdePages = await diContainer.get('Pde_Desk_Web_Browser_pdePages__mountPdePages');
    class Element {
        constructor(tag='div') {this.tagName=tag;}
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
            const matches=item=>selector==='[data-pde-status]' ? 'data-pde-status' in item.attributes :
                selector==='nav[aria-label="PDE Desk"]' ? item.tagName==='nav'&&item.attributes['aria-label']==='PDE Desk' :
                    selector==='main' ? item.tagName==='main' :
                        selector.startsWith('[data-pde-page=') ? item.attributes['data-pde-page']===selector.slice(16,-2) : false;
            const pending=[...this.children];
            while(pending.length) {const item=pending.shift();if(!(item instanceof Element))continue;
                if(matches(item))return item;pending.unshift(...item.children);}
            return null;
        }
        addEventListener(name, callback) {this.listeners.set(name, callback);}
    }
    const document = {createElement:tag => new Element(tag), createTextNode:text => ({textContent:text}),
        defaultView:{location:{origin:'https://desk.example'}}};
    const container = new Element();
    const resourceRoot = new Element();
    const templateRoot = new Element('div');templateRoot.setAttribute('data-template-source','host-adaptation');
    const heading = new Element('header');heading.append(new Element('h1'));
    const nav = new Element('nav');nav.setAttribute('aria-label','PDE Desk');
    const main = new Element('main');
    const routes=['/pde/about','/pde/dashboard','/pde/connect','/pde/settings','/pde/monitor'];
    for (const route of routes) {
        const link=new Element('a');link.setAttribute('href',route);nav.append(link);
        const section=new Element('section');section.setAttribute('data-pde-page',route);section.hidden=true;main.append(section);
    }
    templateRoot.append(heading,nav,main);
    let resetConfirmations=0, resetWrites=0, resetBlockedStatus='';
    const snapshot={status:'available',observedAt:'2026-12-03T00:00:00Z',source:'runtime-owner-local-snapshot',
        installation:{id:'desk',publicKey:{kty:'OKP',crv:'Ed25519',x:'desk-public-key'}},
        attachments:[{office:'office-1',label:'Example Office',origin:'https://office.example',publicKey:{kty:'OKP',crv:'Ed25519',x:'office-public-key'}}],
        trustedGates:[{id:'gate-1',origin:'https://gate.example',fingerprint:'gate-fingerprint',publicKey:{kty:'OKP',crv:'Ed25519',x:'gate-public-key'}}],
        policies:{activeEntries:1,removedEntries:0,configuredOperationAssignments:1},operations:[],
        observations:{sessions:'unavailable',consumers:'unavailable',invocations:'unavailable'}};
    let adminAvailability={trust:{available:true,reason:''},policy:{available:true,reason:''}};
    const capabilities = {
        readLocalInstallation:async() => snapshot,
        mountPolicyEditor:() => ({ready:Promise.resolve()}),
        mountDiagnostics:() => ({ready:Promise.resolve({status:'available',count:2}),refresh:async() => ({status:'available',count:2})}),
        getAdminAvailability:() => adminAvailability,
        approveGateKey:async() => ({status:'cancelled'}), resetDeskInstallation:async() => {
            resetConfirmations++;return Object.freeze({status:'cancelled'});
        },
        removeGateTrust:async() => {}, removeOfficeAttachment:async() => {},
    };
    const pages = mountPdePages({document,container,capabilities,resource:{name:'Example Resource'},resourceRoot,templateRoot});
    await pages.ready;
    const root = container.children[0];
    const renderedNav=root.querySelector('nav[aria-label="PDE Desk"]'),renderedMain=root.querySelector('main');
    assert.equal(root.attributes['data-template-source'],'host-adaptation','the supplied host template root is mounted');
    assert.deepEqual(renderedNav.children.map(link => link.attributes.href),
        ['/pde/about','/pde/dashboard','/pde/connect','/pde/settings','/pde/monitor']);
    for (const route of ['/pde/about','/pde/dashboard','/pde/connect','/pde/settings','/pde/monitor']) {
        pages.render({route});
        assert.equal(resourceRoot.hidden, true);
        assert.deepEqual(renderedMain.children.map(section => section.hidden),routes.map(path => path !== route));
    }
    pages.render({route:null});
    assert.ok(renderedMain.children.every(section => section.hidden), 'Resource entry is outside the PDE page views');
    assert.equal(resourceRoot.hidden, false, 'the Resource entry is shown at its root route');
    const settings=renderedMain.children[3];
    const resetButton=settings.children.find(item=>item.textContent==='Reset PDE installation');
    pages.render({route:'/pde/settings'});
    await pages.refreshSettings();
    const findText = (element, text, tag) => {
        const pending=[element];
        while(pending.length) {const item=pending.shift();if(!(item instanceof Element))continue;
            if(item.textContent===text&&(!tag||item.tagName===tag))return item;pending.unshift(...item.children);}
        return null;
    };
    const treeText = element => {
        const pending=[element], lines=[];
        while(pending.length) {const item=pending.shift();if(!(item instanceof Element))continue;
            if(item.textContent)lines.push(item.textContent);pending.unshift(...item.children);}
        return lines.join('\n');
    };
    assert.ok(treeText(settings).includes('Inspect Office public key'));
    assert.ok(treeText(settings).includes('office-public-key'),'stored Office public key is inspectable');
    assert.ok(treeText(settings).includes('Inspect Gate public key'));
    assert.ok(treeText(settings).includes('gate-public-key'),'stored Gate public key is inspectable');
    const trustButton=findText(settings,'Approve Gate key','button');
    assert.equal(trustButton.disabled,false);
    assert.equal(resetButton.disabled,false);
    const resetStatus=settings.children.at(-1);
    const capabilityReset=capabilities.resetDeskInstallation;
    capabilities.resetDeskInstallation=async({onBlocked})=>{
        resetConfirmations++;onBlocked();resetBlockedStatus=resetStatus.textContent;return Object.freeze({status:'cancelled'});
    };
    await resetButton.listeners.get('click')();
    assert.equal(resetConfirmations,1);
    assert.equal(resetWrites,0,'a cancelled confirmation makes no installation reset write');
    assert.match(resetBlockedStatus,/waiting for another tab or Office window/,'the existing reset blocking guidance is retained');
    assert.equal(resetStatus.textContent,'PDE installation reset cancelled. No data was changed.');
    assert.equal(resetButton.disabled,false,'the Person can retry after cancellation');

    adminAvailability={trust:{available:false,reason:'Open this Desk directly to approve Gate trust.'},
        policy:{available:false,reason:'Open this Desk directly to administer local state.'}};
    await pages.refreshSettings();
    assert.equal(trustButton.disabled,true,'Gate approval is unavailable without its owner');
    assert.equal(resetButton.disabled,true,'reset is unavailable without its owner');
    assert.ok(treeText(settings).includes('Open this Desk directly to approve Gate trust.'));
    assert.ok(treeText(settings).includes('Open this Desk directly to administer local state.'));

    pages.render({route:'/pde/monitor'});
    const monitor=renderedMain.children[4];
    const refresh=monitor.children.find(item=>item.textContent==='Refresh Monitor');
    await refresh.listeners.get('click')();
    const monitorText=treeText(monitor);
    assert.match(monitorText,/Desk Runtime is available in this Runtime Owner document/);
    assert.match(monitorText,/Summary source: runtime-owner-local-snapshot/);
    assert.match(monitorText,/Local summary read at: 2026-12-03T00:00:00Z/);
    assert.match(monitorText,/1 Office attachment record and 1 Gate trust record saved locally/);
    assert.match(monitorText,/Invocation history is unavailable here/);
    assert.match(monitorText,/2 local diagnostic records observed/,'the existing local diagnostics view remains mounted');
    capabilities.resetDeskInstallation=capabilityReset;
});

test('TeqTmpl host pages override is included into the document template used by the mount', async t => {
    const {applicationRoot, render} = await createTemplateRenderer(t);
    await writePagesAdaptation(applicationRoot);
    const adapted = await render.perform({name:'index.html', pkg:packageName, data:{}});
    assert.equal(adapted.resultCode, 'SUCCESS');
    assert.match(adapted.content, /<template id="pde-pages-template">[\s\S]*data-host-template="host-pages-adaptation"/);
    assert.match(adapted.content, /data-pde-page="\/pde\/monitor"/);

    const defaultPages = await readFile(new URL('tmpl/web/pages.html', root), 'utf8');
    const templateContent = adapted.content.match(/<template id="pde-pages-template">([\s\S]*?)<\/template>/)?.[1];
    assert.ok(templateContent, 'the TeqTmpl-rendered inert template is available for mounting');
    const marker = templateContent.match(/data-host-template="([^"]+)"/)?.[1];
    assert.equal(marker, 'host-pages-adaptation');
    assert.ok(defaultPages.includes('/pde/monitor'), 'the packaged page template supplies the same five routes');
    await fsPromises.rm(path.join(applicationRoot, 'tmpl/adapt'), {recursive:true, force:true});
    const packaged = await render.perform({name:'index.html', pkg:packageName, data:{}});
    assert.equal(packaged.resultCode, 'SUCCESS');
    assert.match(packaged.content, /<template id="pde-pages-template">[\s\S]*class="pde-pages"/);
    assert.doesNotMatch(packaged.content, /data-host-template=/, 'the package template is the fallback without a host override');

    const {mountPdePages} = await (async() => {
        const diContainer = createContainer();
        return {mountPdePages:await diContainer.get('Pde_Desk_Web_Browser_pdePages__mountPdePages')};
    })();
    class Element {
        constructor(tag='div') {this.tagName=tag;}
        children=[];attributes={};listeners=new Map();hidden=false;textContent='';value='';disabled=false;
        append(...items) {this.children.push(...items);}
        replaceChildren(...items) {this.children=[...items];}
        setAttribute(name,value) {this.attributes[name]=value;}
        querySelector(selector) {
            const matches=item=>selector==='[data-pde-status]' ? 'data-pde-status' in item.attributes :
                selector==='nav[aria-label="PDE Desk"]' ? item.tagName==='nav'&&item.attributes['aria-label']==='PDE Desk' :
                    selector==='main' ? item.tagName==='main' :
                        selector.startsWith('[data-pde-page=') ? item.attributes['data-pde-page']===selector.slice(16,-2) : false;
            const pending=[...this.children];
            while(pending.length) {const item=pending.shift();if(!(item instanceof Element))continue;
                if(matches(item))return item;pending.unshift(...item.children);}
            return null;
        }
        addEventListener(name, callback) {this.listeners.set(name, callback);}
    }
    const document = {createElement:tag=>new Element(tag),createTextNode:text=>({textContent:text}),
        defaultView:{location:{origin:'https://desk.example'}}};
    const container = new Element();
    const templateRoot=new Element('div');templateRoot.setAttribute('data-host-template',marker);
    templateRoot.append(new Element('header'));
    const nav=new Element('nav');nav.setAttribute('aria-label','PDE Desk');
    const main=new Element('main');
    for(const route of ['/pde/about','/pde/dashboard','/pde/connect','/pde/settings','/pde/monitor']) {
        const section=new Element('section');section.setAttribute('data-pde-page',route);main.append(section);
    }
    templateRoot.append(nav,main);
    const pages=mountPdePages({document,container,templateRoot,resourceRoot:new Element(),resource:{name:'Example Resource'},capabilities:{
        readLocalInstallation:async()=>({status:'available',installation:{id:'desk'},attachments:[],trustedGates:[],operations:[]}),
        mountPolicyEditor:()=>({ready:Promise.resolve()}),mountDiagnostics:()=>({refresh:async()=>({status:'empty',count:0})}),
    }});
    await pages.ready;
    assert.equal(container.children[0].attributes['data-host-template'],'host-pages-adaptation',
        'the host-adapted TeqTmpl root reaches and is mounted by the common presenter');
});
