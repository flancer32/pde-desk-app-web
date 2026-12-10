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
        getAttribute(name) {return this.attributes[name] ?? null;}
        removeAttribute(name) {delete this.attributes[name];}
        querySelector(selector) {
            const matches=item=>selector==='[data-pde-status]' ? 'data-pde-status' in item.attributes :
                selector==='nav[aria-label="Desk pages"]' ? item.tagName==='nav'&&item.attributes['aria-label']==='Desk pages' :
                    selector==='main' ? item.tagName==='main' :
                        selector.startsWith('[data-pde-page=') ? item.attributes['data-pde-page']===selector.slice(16,-2) : false;
            const pending=[...this.children];
            while(pending.length) {const item=pending.shift();if(!(item instanceof Element))continue;
                if(matches(item))return item;pending.unshift(...item.children);}
            return null;
        }
        querySelectorAll(selector) {
            const matches=item=>selector==='[data-resource-entry]' ? 'data-resource-entry' in item.attributes :
                selector==='[data-desk-route]' ? 'data-desk-route' in item.attributes : false;
            const found=[],pending=[...this.children];
            while(pending.length) {const item=pending.shift();if(!(item instanceof Element))continue;
                if(matches(item))found.push(item);pending.unshift(...item.children);}
            return found;
        }
        addEventListener(name, callback) {this.listeners.set(name, callback);}
    }
    const shell = new Element('body');
    const sharedHeader = new Element('header');
    const menu = new Element('details');
    const nav = new Element('nav');nav.setAttribute('aria-label','Desk pages');nav.closest=selector=>selector==='details'?menu:null;
    const primary = new Element('nav');primary.setAttribute('aria-label','Primary');
    const footer = new Element('footer');
    const homeLink = new Element('a');homeLink.setAttribute('href','/');
    const resourceLink = new Element('a');resourceLink.setAttribute('data-resource-entry','');
    const primaryPdeLink = new Element('a');primaryPdeLink.setAttribute('href','/pde/dashboard');
    primaryPdeLink.setAttribute('data-desk-route','/pde/dashboard');primaryPdeLink.setAttribute('data-desk-section','pde');
    primary.append(homeLink,resourceLink,primaryPdeLink);
    const routes=['/pde/about','/pde/dashboard','/pde/connect','/pde/settings','/pde/monitor'];
    for (const route of routes) {
        const link=new Element('a');link.setAttribute('href',route);link.setAttribute('data-desk-route',route);nav.append(link);
    }
    menu.append(nav);sharedHeader.append(menu);shell.append(sharedHeader,primary,footer);
    const document = {createElement:tag => new Element(tag), createTextNode:text => ({textContent:text}),
        querySelector:selector => shell.querySelector(selector), querySelectorAll:selector => shell.querySelectorAll(selector),
        defaultView:{location:{origin:'https://desk.example'}}};
    const container = new Element();
    const templateRoot = new Element('div');templateRoot.setAttribute('data-template-source','host-adaptation');
    const main = new Element('main');
    for (const route of routes) {
        const section=new Element('section');section.setAttribute('data-pde-page',route);section.hidden=true;main.append(section);
    }
    templateRoot.append(main);
    let resetConfirmations=0, resetWrites=0, resetBlockedStatus='';
    const snapshot={status:'available',observedAt:'2026-12-03T00:00:00Z',source:'runtime-owner-local-snapshot',
        installation:{id:'desk',publicKey:{kty:'OKP',crv:'Ed25519',x:'desk-public-key'}},
        attachments:[{office:'office-1',label:'Example Office',origin:'https://office.example',publicKey:{kty:'OKP',crv:'Ed25519',x:'office-public-key'}}],
        trustedGates:[{id:'gate-1',origin:'https://gate.example',fingerprint:'gate-fingerprint',publicKey:{kty:'OKP',crv:'Ed25519',x:'gate-public-key'}}],
        policies:{activeEntries:1,removedEntries:0,configuredOperationAssignments:1},operations:[],
        observations:{sessions:'unavailable',consumers:'unavailable',invocations:'unavailable'}};
    let adminAvailability={trust:{available:true,reason:''},policy:{available:true,reason:''}};
    let policyPresentationArguments;
    const capabilities = {
        readLocalInstallation:async() => snapshot,
        mountPolicyEditor:input => {policyPresentationArguments=input;return {ready:Promise.resolve()};},
        mountDiagnostics:() => ({ready:Promise.resolve({status:'available',count:2}),refresh:async() => ({status:'available',count:2})}),
        getAdminAvailability:() => adminAvailability,
        approveGateKey:async() => ({status:'cancelled'}), resetDeskInstallation:async() => {
            resetConfirmations++;return Object.freeze({status:'cancelled'});
        },
        removeGateTrust:async() => {}, removeOfficeAttachment:async() => {},
    };
    const policyPresentation={operationLabels:{read:'Read'},operationGroups:{read:'Read'},operationEffects:{read:'No changes'},operationNotes:{read:'Resource note.'}};
    const pages = mountPdePages({document,container,capabilities,resource:{name:'Example Resource',entrypoint:'/example',policyPresentation},templateRoot});
    await pages.ready;
    const root = container.children[0];
    const renderedNav=shell.querySelector('nav[aria-label="Desk pages"]'),renderedMain=root.querySelector('main');
    assert.equal(root.attributes['data-template-source'],'host-adaptation','the supplied host template root is mounted');
    assert.deepEqual(renderedNav.children.map(link => link.attributes.href),
        ['/pde/about','/pde/dashboard','/pde/connect','/pde/settings','/pde/monitor']);
    assert.equal(resourceLink.attributes.href,'/example','the common shell uses the host Resource entrypoint');
    for (const route of ['/pde/about','/pde/dashboard','/pde/connect','/pde/settings','/pde/monitor']) {
        pages.render({route});
        assert.deepEqual(renderedMain.children.map(section => section.hidden),routes.map(path => path !== route));
        assert.equal(primaryPdeLink.attributes['aria-current'],'location');
        for (const link of renderedNav.children) assert.equal(link.attributes['aria-current'],link.attributes['data-desk-route']===route?'page':undefined);
        menu.open=true;renderedNav.listeners.get('click')({target:{closest:()=>renderedNav.children.find(link=>link.attributes['data-desk-route']===route)}});
        assert.equal(menu.open,false,'selecting a menu link closes the menu, including the current page');
    }
    pages.render({route:null});
    assert.ok(renderedMain.children.every(section => section.hidden), 'Resource UI is not mounted inside PDE routes');
    const settings=renderedMain.children[3];
    const resetButton=settings.children.find(item=>item.textContent==='Reset PDE installation');
    pages.render({route:'/pde/settings'});
    await pages.refreshSettings();
    assert.deepEqual(Object.fromEntries(Object.entries(policyPresentationArguments).filter(([key])=>key.startsWith('operation'))),policyPresentation,
        'Resource-supplied Operation metadata reaches the shared Policy editor');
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
