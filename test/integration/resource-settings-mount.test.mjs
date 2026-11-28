import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {renderResourceSettingsMount} from '../../web/resource-settings-mount.mjs';

class Element {
    /** @param {string} tagName */
    constructor(tagName) {
        this.tagName = tagName;
        /** @type {Element[]} */ this.children = [];
        /** @type {Record<string, any>} */ this.attributes = {};
        /** @type {Record<string, ()=>void>} */ this.listeners = {};
        /** @type {Element|null} */ this.parentElement = null;
        this.textContent = '';
    }
    /** @param {Element} child */
    append(child) {child.parentElement?.remove(child); this.children.push(child); child.parentElement = this;}
    /** @param {...Element} children */
    replaceChildren(...children) {for (const child of this.children) child.parentElement = null; this.children = []; for (const child of children) this.append(child);}
    /** @param {Element} child */
    remove(child) {const index = this.children.indexOf(child); if (index >= 0) this.children.splice(index, 1); child.parentElement = null;}
    /** @param {string} name @param {string} value */
    setAttribute(name, value) {this.attributes[name] = value;}
    /** @param {string} name @param {()=>void} callback */
    addEventListener(name, callback) {this.listeners[name] = callback;}
}

function fixture() {
    /** @type {any} */
    const container = new Element('div');
    /** @type {any} */
    const document = {createElement:(/** @type {string} */ tagName) => new Element(tagName)};
    /** @type {any} */
    const state = {mounted:false, mounting:false};
    return {container, document, state};
}

test('successful Resource settings mount remains single-instance and keeps its handlers', () => {
    const {container, document, state} = fixture();
    let mounts = 0;
    let handled = 0;
    /** @param {{container:Element}} input */
    const settings = ({container}) => {
        mounts++;
        const form = new Element('form');
        form.addEventListener('submit', () => handled++);
        container.append(form);
    };

    assert.equal(renderResourceSettingsMount({state, container, document, settings, input:{}}), 'mounted');
    const form = container.children[0];
    assert.equal(state.mounted, true);
    assert.equal(container.children.length, 1);
    assert.equal(renderResourceSettingsMount({state, container, document, settings, input:{}}), 'skipped');
    assert.equal(mounts, 1);
    assert.equal(container.children[0], form);
    form.listeners.submit();
    assert.equal(handled, 1);
});

test('a failed partial mount is visible and a later successful attempt recovers once', () => {
    const {container, document, state} = fixture();
    const partial = new Element('form');
    assert.equal(renderResourceSettingsMount({state, container, document, settings:(/** @type {{container:Element}} */ {container}) => {
        container.append(partial);
        throw Error('temporary settings failure');
    }, input:{}}), 'failed');
    assert.equal(state.mounted, false);
    assert.equal(partial.parentElement, null, 'partial output is detached');
    assert.equal(container.children.length, 1);
    assert.equal(container.children[0].attributes.role, 'alert');
    assert.match(container.children[0].textContent, /temporary settings failure/);

    let handled = 0;
    let retries = 0;
    /** @param {{container:Element}} input */
    const settings = ({container}) => {
        retries++;
        const form = new Element('form');
        form.addEventListener('submit', () => handled++);
        container.append(form);
    };
    assert.equal(renderResourceSettingsMount({state, container, document, settings, input:{}}), 'mounted');
    assert.equal(state.mounted, true);
    assert.equal(container.children.length, 1);
    assert.equal(container.children[0].tagName, 'form');
    container.children[0].listeners.submit();
    assert.equal(handled, 1);
    assert.equal(renderResourceSettingsMount({state, container, document, settings, input:{}}), 'skipped');
    assert.equal(retries, 1);
    assert.equal(container.children.length, 1);
});

test('settingsReady reentrancy cannot mount recursively or conceal a failed mount', () => {
    const {container, document, state} = fixture();
    let attempts = 0;
    let readyCalls = 0;
    /** @param {{container:Element}} input */
    const settings = ({container}) => {
        attempts++;
        container.append(new Element('form'));
        throw Error('visible original failure');
    };
    const settingsReady = () => {
        readyCalls++;
        assert.equal(renderResourceSettingsMount({state, container, document, settings, input:{}}), 'skipped');
    };

    assert.equal(renderResourceSettingsMount({state, container, document, settings, input:{}, settingsReady}), 'failed');
    assert.equal(attempts, 1);
    assert.equal(readyCalls, 1);
    assert.equal(state.mounted, false);
    assert.equal(container.children.length, 1);
    assert.match(container.children[0].textContent, /visible original failure/);
});

test('Desk initializes the Runtime owner before handing Resource settings integration to the UI', async() => {
    const startup = await readFile(new URL('../../web/desk.mjs', import.meta.url), 'utf8');
    const runtimeStart = startup.indexOf('runtimeClient = await lifecycle.acquire(');
    const resourceMount = startup.indexOf('applicationPresentation = presentation.mount(');
    assert.ok(runtimeStart >= 0 && resourceMount > runtimeStart,
        'the Resource UI cannot mount until the Runtime owner has initialized');
    const capabilities = await readFile(new URL('../../web/capabilities.mjs', import.meta.url), 'utf8');
    assert.match(capabilities, /mountResourceSettings = \(\{container, document\}\) => renderResourceSettingsMount/);
    assert.match(capabilities, /settings:presentation\?\.settings/);
});
