import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPolicyEditor} from '../../web/policy-editor.mjs';

class Element {
    /** @type {string} */ tag;
    /** @type {Element[]} */ children = [];
    /** @type {Record<string,Function>} */ listeners = {};
    /** @type {Record<string,string>} */ attributes = {};
    /** @type {string} */ textContent = '';
    /** @type {string} */ value = '';
    /** @type {boolean} */ checked = false;
    /** @param {string} tag */
    constructor(tag) { this.tag = tag; }
    /** @param {...Element} children */
    append(...children) { this.children.push(...children); }
    /** @param {...Element} children */
    replaceChildren(...children) { this.children = children; }
    /** @param {string} name @param {string} value */
    setAttribute(name, value) { this.attributes[name] = value; }
    /** @param {string} type @param {Function} callback */
    addEventListener(type, callback) { this.listeners[type] = callback; }
    /** @param {string} type @param {any} [event] */
    dispatch(type, event = {}) { return this.listeners[type]?.({preventDefault() {}, ...event}); }
}

const document = {
    /** @param {string} tag */
    createElement:tag => new Element(tag),
    /** @param {string} text */
    createTextNode:text => Object.assign(new Element('#text'), {textContent:text}),
};
/** @param {Element} element @returns {Element[]} */
const descendants = element => [element, ...element.children.flatMap(child => child instanceof Element ? descendants(child) : [])];

const enrollments = [
    {context:{deskId:'desk-id',gate:'gate-a',account:'account-a',consumerAccess:'access-a',office:'office-a',desk:'desk'},
        officeLabel:'Office A',enrollmentStatus:'enrolled',gateOAuthStatus:'unknown',policy:['read']},
    {context:{deskId:'desk-id',gate:'gate-b',account:'account-b',consumerAccess:'access-b',office:'office-b',desk:'desk'},
        officeLabel:'Office B',enrollmentStatus:'enrolled',gateOAuthStatus:'unknown',policy:[]},
];
const operations = [{code:'read',description:'Read a record.'},{code:'send',description:'Send a message.'}];

test('Policy editor defaults to saved codes and saves Select all only for the selected enrollment', async() => {
    /** @type {any[]} */ const calls = [];
    const container = new Element('main');
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations, operationNotes:{send:'This sends a message.'},
        listPolicies:() => enrollments,
        savePolicy:async input => {calls.push(input); return {status:'saved', operationCodes:[...input.codes]};}});
    await editor.ready;
    const tree = descendants(container);
    const checks = tree.filter(item => item.tag === 'input');
    assert.deepEqual(checks.map(item => [item.value, item.checked]), [['read', true], ['send', false]]);
    const buttons = tree.filter(item => item.tag === 'button');
    buttons.find(item => item.textContent === 'Select all Operations for this enrollment')?.dispatch('click');
    const form = descendants(container).find(item => item.tag === 'form');
    assert.ok(form);
    await form.dispatch('submit');
    assert.deepEqual(calls, [{context:enrollments[0].context, expected:['read'], codes:['read','send']}]);
    assert.match(descendants(container).find(item => item.attributes.role === 'status')?.textContent ?? '', /saved by the Desk Runtime Owner/);
});

test('stale or removed enrollment edits refresh visibly without saving another enrollment', async() => {
    const container = new Element('main');
    let reads = 0;
    /** @type {any[]} */ const saves = [];
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations,
        listPolicies:() => reads++ === 0 ? enrollments : [{...enrollments[0], policy:['send']}],
        savePolicy:async input => {saves.push(input); throw Error('Policy changed');}});
    await editor.ready;
    const tree = descendants(container);
    tree.find(item => item.tag === 'button' && item.textContent === 'Select all Operations for this enrollment')?.dispatch('click');
    const form = descendants(container).find(item => item.tag === 'form');
    assert.ok(form);
    await form.dispatch('submit');
    assert.equal(saves.length, 1);
    assert.equal(saves[0].context, enrollments[0].context);
    assert.equal(reads, 2);
    assert.match(descendants(container).find(item => item.attributes.role === 'status')?.textContent ?? '', /was not saved.*refreshed/);
    const renderedForm = descendants(container).find(item => item.tag === 'form');
    assert.match(renderedForm?.children[3]?.children[0]?.textContent ?? '', /send/);
});
