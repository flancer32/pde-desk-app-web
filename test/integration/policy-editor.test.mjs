import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPolicyEditor} from '../../web/policyEditor.mjs';

class Element {
    /** @type {string} */ tag;
    /** @type {string} */ className='';
    /** @type {string} */ type='';
    /** @type {Element[]} */ children = [];
    /** @type {Record<string,Function>} */ listeners = {};
    /** @type {Record<string,string>} */ attributes = {};
    /** @type {string} */ textContent = '';
    /** @type {string} */ value = '';
    /** @type {boolean} */ checked = false;
    /** @type {boolean} */ disabled = false;
    /** @type {boolean} */ hidden = false;
    /** @type {boolean} */ selected = false;
    /** @type {boolean} */ open = false;
    /** @type {number} */ scrollIntoViewCalls=0;
    /** @type {number} */ focusCalls=0;
    /** @param {string} tag */
    constructor(tag) { this.tag = tag; }
    /** @param {...Element} children */
    append(...children) { this.children.push(...children); }
    /** @param {...Element} children */
    prepend(...children) { this.children.unshift(...children); }
    /** @param {...Element} children */
    replaceChildren(...children) { this.children = children; }
    /** @param {string} name @param {string} value */
    setAttribute(name, value) { this.attributes[name] = value; }
    /** @param {string} type @param {Function} callback */
    addEventListener(type, callback) { this.listeners[type] = callback; }
    /** @param {string} type @param {any} [event] */
    dispatch(type, event = {}) { return this.listeners[type]?.({preventDefault() {}, ...event}); }
    scrollIntoView(){this.scrollIntoViewCalls++;}
    focus(){this.focusCalls++;}
}

const document = {
    /** @type {Element|null} */ activeElement:null,
    defaultView:{confirm:()=>true},
    /** @param {string} tag */
    createElement:tag => new Element(tag),
    /** @param {string} text */
    createTextNode:text => Object.assign(new Element('#text'), {textContent:text}),
};
/** @param {Element} element @returns {Element[]} */
const descendants = element => [element, ...element.children.flatMap(child => child instanceof Element ? descendants(child) : [])];
/** @param {Element} element @returns {string} */
const text = element => `${element.textContent}${element.children.map(text).join('')}`;

const consumers = [
    {context:{deskId:'desk-id',gate:'gate-a',account:'account-a',consumer:'access-a',office:'office-a',desk:'desk'},
        officeLabel:'Office A',gateOAuthStatus:'unknown',policy:['read']},
    {context:{deskId:'desk-id',gate:'gate-b',account:'account-b',consumer:'access-b',office:'office-b',desk:'desk'},
        officeLabel:'Office B',gateOAuthStatus:'unknown',policy:[]},
];
const operations = [{code:'read',description:'Read a record.'},{code:'send',description:'Send a message.'}];

test('Desk administration can manually remove a stale local Consumer relationship',async()=>{
    let records=[consumers[0]],removed;
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),operations,
        listPolicies:()=>records,confirmRemoval:()=>true,
        savePolicy:async()=>({status:'cancelled'}),
        removePolicy:async context=>{removed=context;records=[];}});
    await editor.ready;
    const button=descendants(container).find(item=>item.tag==='button'&&item.textContent==='Remove local Consumer relationship');
    assert.ok(button);
    await button.dispatch('click');
    assert.deepEqual(removed,consumers[0].context);
    assert.match(descendants(container).find(item=>item.attributes.role==='status')?.textContent??'',/removed locally/);
});

test('Policy editor defaults to saved codes and saves Select all only for the selected Consumer', async() => {
    /** @type {any[]} */ const calls = [];
    const container = new Element('main');
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations, operationNotes:{send:'This sends a message.'},
        listPolicies:() => consumers,
        savePolicy:async input => {calls.push(input); return {status:'saved', operationCodes:[...input.codes]};}});
    await editor.ready;
    const tree = descendants(container);
    const checks = tree.filter(item => item.tag === 'input' && item.type === 'checkbox');
    assert.deepEqual(checks.map(item => [item.value, item.checked]), [['read', true], ['send', false]]);
    const buttons = tree.filter(item => item.tag === 'button');
    buttons.find(item => item.textContent === 'Allow all')?.dispatch('click');
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [true, true]);
    const clear = buttons.find(item => item.textContent === 'Deny all');
    clear?.dispatch('click');
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [false, false]);
    buttons.find(item => item.textContent === 'Allow all')?.dispatch('click');
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [true, true]);
    const form = descendants(container).find(item => item.tag === 'form');
    assert.ok(form);
    buttons.find(item => item.textContent === 'Review changes')?.dispatch('click');
    await buttons.find(item => item.textContent === 'Save changes')?.dispatch('click');
    assert.deepEqual(calls.map(({context,expected,codes})=>({context,expected,codes})), [{context:consumers[0].context, expected:['read'], codes:['read','send']}]);
    assert.deepEqual(calls[0].record.context,consumers[0].context);
    assert.match(descendants(container).find(item => item.attributes.role === 'status')?.textContent ?? '', /saved by the Desk Runtime Owner/);
});

test('Policy choices and saved Operations use readable labels with technical identifiers disclosed on demand', async() => {
    const container = new Element('main');
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations,
        listPolicies:() => consumers,
        savePolicy:async input => ({status:'saved', operationCodes:[...input.codes]})});
    await editor.ready;
    const tree = descendants(container);
    const select = tree.find(item => item.tag === 'select');
    assert.ok(select);
    assert.deepEqual(select.children.map(option => option.textContent), [
        'Consumer name pending metadata · 1',
        'Consumer name pending metadata · 2',
    ]);
    const provenance = tree.find(item => item.tag === 'dl'&&item.className==='pde-policy-provenance');
    assert.match(provenance ? text(provenance) : '', /Consumer name pending metadata.*Office name pending metadata/);
    for (const identifier of ['gate-a', 'account-a', 'access-a', 'office-a', 'desk']) {
        assert.ok(!select.children.some(option => option.textContent.includes(identifier)));
        assert.ok(!provenance || !text(provenance).includes(identifier));
    }
    const currentPolicy = tree.find(item => item.attributes.role === 'status');
    assert.match(text(container), /Saved: 1 of 2 available Operations allowed/);
    assert.match(text(provenance ?? new Element('#missing-provenance')), /Gate origin.*unavailable/);
    const operationLabels = tree.filter(item => item.tag === 'label').map(text);
    assert.ok(operationLabels.some(label => /read/.test(label)));
    assert.ok(operationLabels.some(label => /send/.test(label)));
    assert.doesNotMatch(tree.filter(item=>item.className==='pde-policy-operation').map(text).join(' '),/Read a record\./,
        'Full Operation descriptions stay in the Details dialog.');
    assert.doesNotMatch(operationLabels.join(' '), /(?:^|\s)(?:read|send):/);
    const technical = tree.find(item => item.tag === 'details'&&item.className==='pde-policy-technical');
    assert.ok(technical);
    assert.equal(technical.attributes.open, undefined);
    assert.match(text(technical), /gate-a/);
    assert.match(text(technical), /account-a/);
    assert.match(text(technical), /access-a/);
    assert.match(text(technical), /office-a/);
    assert.match(text(technical), /Desk ID.*desk-id/);
    assert.match(text(technical), /desk/);
    assert.doesNotMatch(text(technical), /read — Read/);
});

test('Operation selection preserves focused checkbox nodes and keyboard editing continuity', async() => {
    const container = new Element('main');
    /** @type {any[]} */ const saves = [];
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations,
        listPolicies:() => consumers,
        savePolicy:async input => {saves.push(input); return {status:'saved', operationCodes:[...input.codes]};}});
    await editor.ready;
    const checks = descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox');
    const firstCheckbox = checks[0];
    const secondCheckbox = checks[1];
    document.activeElement = firstCheckbox;
    firstCheckbox.checked = false;
    firstCheckbox.dispatch('change');
    assert.equal(document.activeElement, firstCheckbox);
    assert.equal(descendants(container).find(item => item.tag === 'input' && item.type === 'checkbox'), firstCheckbox);
    document.activeElement = secondCheckbox;
    secondCheckbox.checked = true;
    secondCheckbox.dispatch('change');
    assert.equal(document.activeElement, secondCheckbox);
    assert.equal(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox')[1], secondCheckbox);
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [false, true]);
    const form = descendants(container).find(item => item.tag === 'form');
    assert.ok(form);
    const tree = descendants(container);
    tree.find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    await tree.find(item => item.tag === 'button' && item.textContent === 'Save changes')?.dispatch('click');
    assert.deepEqual(saves[0].codes, ['send']);
});

test('changing staged Operations invalidates review and saving uses the next reviewed selection', async() => {
    const container = new Element('main');
    /** @type {any[]} */ const saves = [];
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations,
        listPolicies:() => consumers,
        savePolicy:async input => {saves.push(input); return {status:'saved', operationCodes:[...input.codes]};}});
    await editor.ready;
    const tree = descendants(container);
    const send = tree.find(item => item.tag === 'input' && item.type === 'checkbox' && item.value === 'send');
    assert.ok(send);
    send.checked = true;
    send.dispatch('change');
    tree.find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    const reviewPanel = descendants(container).find(item => item.tag === 'section'&&item.className==='pde-policy-review');
    assert.ok(reviewPanel);
    assert.equal(reviewPanel.hidden, false);
    assert.equal(reviewPanel.scrollIntoViewCalls,1);
    assert.equal(reviewPanel.focusCalls,1);

    send.checked = false;
    send.dispatch('change');
    assert.equal(reviewPanel.hidden, true);
    assert.equal(descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.disabled, true);
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.dispatch('click');
    assert.equal(saves.length, 0);

    send.checked = true;
    send.dispatch('change');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.dispatch('click');
    assert.deepEqual(saves.map(input => ({context:input.context, expected:input.expected, codes:input.codes})), [
        {context:consumers[0].context, expected:['read'], codes:['read','send']},
    ]);
});

test('catalogue replacement preserves staged choices and invalidates review', async()=>{
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),operations,
        listPolicies:()=>consumers,savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    const send=descendants(container).find(item=>item.tag==='input'&&item.type==='checkbox'&&item.value==='send');
    assert.ok(send);send.checked=true;send.dispatch('change');
    descendants(container).find(item=>item.tag==='button'&&item.textContent==='Review changes')?.dispatch('click');
    editor.replaceOperations([{code:'new.Tool',description:'New operation'}]);
    assert.equal(editor.hasUnsavedChanges(),true);
    assert.match(text(container),/send/);
    assert.equal(descendants(container).find(item=>item.tag==='button'&&item.textContent==='Save changes')?.disabled,true);
});

test('catalogue refresh keeps the selected Consumer and its staged Policy', async()=>{
    const records=[{kind:'default',context:{deskId:'desk-id',office:'office-a'},policy:['read']},
        {...consumers[0],consumerName:'OpenAI',policy:['read','send']}];
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),operations,
        listPolicies:()=>structuredClone(records),savePolicy:async()=>({status:'cancelled'})});
    await editor.ready;
    const select=descendants(container).find(item=>item.tag==='select');
    assert.ok(select);select.value='1';select.dispatch('change');
    const send=descendants(container).find(item=>item.tag==='input'&&item.type==='checkbox'&&item.value==='send');
    assert.ok(send);send.checked=false;send.dispatch('change');
    editor.replaceOperations([...operations,{code:'new.Tool',description:'New operation'}]);
    const result=await editor.refresh({preserveStaged:true});
    assert.equal(result.selected.consumerName,'OpenAI');
    assert.equal(editor.hasUnsavedChanges(),true);
    assert.equal(descendants(container).find(item=>item.tag==='input'&&item.value==='send')?.checked,false);
});

test('changing the selected Consumer invalidates reviewed target before save', async() => {
    const container = new Element('main');
    /** @type {any[]} */ const saves = [];
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations,
        listPolicies:() => consumers,
        savePolicy:async input => {saves.push(input); return {status:'saved', operationCodes:[...input.codes]};}});
    await editor.ready;
    const tree = descendants(container);
    const send = tree.find(item => item.tag === 'input' && item.type === 'checkbox' && item.value === 'send');
    assert.ok(send);
    send.checked = true;
    send.dispatch('change');
    tree.find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    const select = descendants(container).find(item => item.tag === 'select');
    assert.ok(select);
    select.value = '1';
    select.dispatch('change');
    assert.equal(descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.disabled, true);
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.dispatch('click');
    assert.equal(saves.length, 0);
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [false, false]);
});

test('Policy targets from different Desk installations remain isolated by desk identity', async() => {
    const container = new Element('main');
    const records = [consumers[0], {...consumers[0], context:{...consumers[0].context, deskId:'another-desk'}, policy:[]}];
    /** @type {any[]} */ const saves = [];
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations,
        listPolicies:() => records,
        savePolicy:async input => {saves.push(input); return {status:'saved', operationCodes:[...input.codes]};}});
    await editor.ready;
    const select = descendants(container).find(item => item.tag === 'select');
    assert.ok(select);
    select.value = '1';
    select.dispatch('change');
    descendants(container).find(item => item.tag === 'button' && item.textContent === 'Allow all')?.dispatch('click');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.dispatch('click');
    assert.equal(saves.length, 1);
    assert.equal(saves[0].context.deskId, 'another-desk');

    select.value = '0';
    select.dispatch('change');
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [true, false]);
});

test('confirmed stale Policy refresh keeps the submitted draft for deliberate conditional retry', async() => {
    const container = new Element('main');
    let reads = 0;
    /** @type {any[]} */ const saves = [];
    const changed = {...consumers[0], policy:['send']};
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations,
        listPolicies:() => reads++ === 0 ? consumers : [changed, consumers[1]],
        savePolicy:async input => {saves.push(input); if (saves.length === 1) throw Error('arbitrary persistence message'); return {status:'saved', operationCodes:[...input.codes]};}});
    await editor.ready;
    const tree = descendants(container);
    tree.find(item => item.tag === 'button' && item.textContent === 'Allow all')?.dispatch('click');
    tree.find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    await tree.find(item => item.tag === 'button' && item.textContent === 'Save changes')?.dispatch('click');
    assert.match(descendants(container).find(item => item.attributes.role === 'status')?.textContent ?? '', /Policy changed/);
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [true, true]);
    assert.equal(descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.disabled, true,
        'a refreshed Policy invalidates the previous review until the current state is reviewed again');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    assert.equal(descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.disabled, false);
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.dispatch('click');
    assert.deepEqual(saves.map(input => input.expected), [['read'], ['send']]);
});

test('peer Policy updates replace a pristine selection without creating a stale staged draft', async() => {
    const container = new Element('main');
    let current = consumers;
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations,
        listPolicies:() => current,
        savePolicy:async input => ({status:'saved', operationCodes:[...input.codes]})});
    await editor.ready;
    current = [{...consumers[0], policy:['send']}, consumers[1]];
    await editor.refresh({selectFirst:false, preserveStaged:true});
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [false, true]);
    assert.equal(descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.disabled, true,
        'a pristine peer view does not offer to save its previous Policy over the refreshed value');
});

test('removed Consumer requires deliberate selection and does not transfer its draft', async() => {
    const container = new Element('main');
    let reads = 0;
    /** @type {any[]} */ const saves = [];
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations,
        listPolicies:() => reads++ === 0 ? consumers : [consumers[1]],
        savePolicy:async input => {saves.push(input); throw Error('conditional update rejected');}});
    await editor.ready;
    descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox')[1].checked = true;
    descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox')[1].dispatch('change');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.dispatch('click');
    const status = descendants(container).find(item => item.attributes.role === 'status')?.textContent ?? '';
    assert.match(status, /no longer available/);
    const select = descendants(container).find(item => item.tag === 'select');
    assert.ok(select);
    assert.equal(select.disabled, false);
    assert.equal(select.children.length, 2);
    select.value = '';
    select.dispatch('change');
    assert.equal(descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.disabled, true);
    select.value = '0';
    select.dispatch('change');
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [false, false]);
    assert.equal(descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.disabled, true);
    assert.equal(saves.length, 1);
});

test('a matching refreshed Policy does not turn a lost save acknowledgment into confirmed success', async() => {
    const container = new Element('main');
    let reads = 0;
    let current = consumers;
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations,
        listPolicies:() => reads++ === 0 ? current : current,
        savePolicy:async input => {
            current = [{...consumers[0], policy:[...input.codes]}, consumers[1]];
            throw Error('acknowledgment lost');
        }});
    await editor.ready;
    const send = descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox')[1];
    send.checked = true;
    send.dispatch('change');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.dispatch('click');
    assert.match(descendants(container).find(item => item.attributes.role === 'status')?.textContent ?? '', /result is unconfirmed.*matches the staged edits/);
    assert.equal(descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.disabled, true,
        'a refreshed Policy requires a fresh review after an unconfirmed save result');
});

test('persistence failure and unavailable refresh report only observed state and retain staged edits', async() => {
    const container = new Element('main');
    let reads = 0;
    let available = true;
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document), operations,
        listPolicies:() => {reads++; if (!available) throw Error('runtime unavailable'); return consumers;},
        savePolicy:async() => {throw Error('database unavailable');}});
    await editor.ready;
    const send = descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox')[1];
    send.checked = true;
    send.dispatch('change');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.dispatch('click');
    assert.match(descendants(container).find(item => item.attributes.role === 'status')?.textContent ?? '', /Save failed.*Policy is unchanged/);
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [true, true]);
    available = false;
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    await descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.dispatch('click');
    assert.match(descendants(container).find(item => item.attributes.role === 'status')?.textContent ?? '', /result is unknown.*unavailable/);
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [true, true]);
    assert.match(descendants(container).find(item => item.attributes.role === 'status')?.textContent ?? '', /unavailable/);
    assert.equal(descendants(container).find(item => item.tag === 'button' && item.textContent === 'Save changes')?.disabled, true);
    available = true;
    await editor.refresh();
    assert.deepEqual(descendants(container).filter(item => item.tag === 'input' && item.type === 'checkbox').map(item => item.checked), [true, true]);
    assert.equal(reads, 4);
});

test('compact Policy editor renders one editable row per operation with changed-only review', async() => {
    const container = new Element('main');
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document),
        operations:[{code:'read', label:'Read records', description:'Read a record.', group:'read'}, {code:'send', label:'Send text', description:'Send a message.', group:'write', effect:'sends a message'}],
        scopeDescription:'This Resource access is limited to this Consumer relationship.',
        effectsDescription:'Write Operations send text only.', reviewWarning:'Review these Resource changes before saving.',
        listPolicies:() => [{...consumers[0], policy:['read']}], savePolicy:async input => ({status:'saved', operationCodes:[...input.codes]})});
    await editor.ready;
    const tree = descendants(container);
    assert.equal(tree.filter(item => item.tag === 'input' && item.type === 'checkbox').length, 2);
    assert.match(text(container), /This Resource access is limited to this Consumer relationship\./);
    assert.match(text(container), /Write Operations send text only\./);
    assert.doesNotMatch(text(container), /Telegram|account-wide/);
    assert.doesNotMatch(text(container), /Current saved Policy|Staged edits|Available Operations/);
    assert.match(text(container), /Saved: 1 of 2 available Operations allowed/);
    assert.ok(tree.some(item => item.tag === 'button' && item.textContent === 'Review changes'));
    const send = tree.find(item => item.tag === 'input' && item.type === 'checkbox' && item.value === 'send');
    assert.ok(send);
    send.checked = true; send.dispatch('change');
    assert.match(text(container), /Unsaved changes\. Saved access remains in effect/);
    tree.find(item => item.tag === 'button' && item.textContent === 'Review changes')?.dispatch('click');
    assert.match(text(container), /Allow.*Send text/);
    assert.match(text(container), /Allow.*Send text.*sends a message/);
    assert.match(text(container), /Review these Resource changes before saving\./);
    const reviewPanel=tree.find(item=>item.className==='pde-policy-review');
    assert.match(text(reviewPanel??new Element('#missing-review')),/Target: Consumer name pending metadata · 1 · Office name pending metadata · 1/);
});

test('Policy editor shows case-sensitive technical operation codes in choices and review', async() => {
    const container = new Element('main');
    const editor = mountPolicyEditor({container:/** @type {any} */ (container), document:/** @type {any} */ (document),
        operations:[{code:'svc.GetUser',label:'Get user',description:'Read user.'},{code:'svc.getUser',label:'Get user',description:'Read user.'}],
        listPolicies:()=>[{...consumers[0],policy:[]}],savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    assert.match(text(container),/svc\.GetUser/);
    assert.match(text(container),/svc\.getUser/);
    const boxes=descendants(container).filter(item=>item.tag==='input' && item.type==='checkbox');
    assert.match(boxes[0].attributes['aria-label'],/svc\.GetUser/);
    assert.match(boxes[1].attributes['aria-label'],/svc\.getUser/);
    boxes[0].checked=true; boxes[0].dispatch('change');
    descendants(container).find(item=>item.tag==='button'&&item.textContent==='Review changes')?.dispatch('click');
    assert.match(text(container),/Allow Get user \[svc\.GetUser\]/);
});

test('Default policy uses the same reviewed editor and leaves classified Unknown Operations out of Read only',async()=>{
    /** @type {any[]} */ const calls=[];
    const record={kind:'default',context:{deskId:'desk-id',office:'office-a'},relationshipRevision:12,
        officeName:'Office A',policy:['unknown','read']};
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),operations:[
        {code:'read',label:'Read records',description:'Read a record.',group:'read'},
        {code:'write',label:'Write records',description:'Write a record.',group:'write'},
        {code:'unknown',label:'Unknown operation',description:'Unknown effect.'},
    ],listPolicies:()=>[record],savePolicy:async input=>{calls.push(input);return {status:'saved',operationCodes:[...input.codes]};}});
    await editor.ready;
    assert.match(text(container),/Default policy/);
    assert.equal(descendants(container).find(item=>item.tag==='button'&&item.textContent==='Remove local Consumer relationship')?.disabled,true);
    descendants(container).find(item=>item.tag==='button'&&item.textContent==='Read only')?.dispatch('click');
    const checks=descendants(container).filter(item=>item.tag==='input' && item.type==='checkbox');
    assert.deepEqual(checks.map(item=>[item.value,item.checked]),[['read',true],['write',false],['unknown',false]]);
    descendants(container).find(item=>item.tag==='button'&&item.textContent==='Review changes')?.dispatch('click');
    assert.match(text(container),/Deny Unknown operation \[unknown\]/);
    const saveButton=descendants(container).find(item=>item.tag==='button'&&item.textContent==='Save changes');
    assert.equal(saveButton?.disabled,false);
    await saveButton?.dispatch('click');
    assert.equal(calls.length,1);
    assert.equal(calls[0].record.kind,'default');
    assert.deepEqual(calls[0].expected,['read','unknown']);
    assert.deepEqual(calls[0].codes,['read']);
});

test('explicit Deny all reviews and stages exact unavailable saved codes',async()=>{
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),
        operations:[{code:'read',description:'Read data',group:'read'}],
        listPolicies:()=>[{...consumers[0],policy:['read','legacy.Exact.Code']}],
        savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    descendants(container).find(item=>item.tag==='button'&&item.textContent==='Deny all')?.dispatch('click');
    assert.match(text(container),/legacy\.Exact\.Code — saved access remains active; staged to deny/);
    descendants(container).find(item=>item.tag==='button'&&item.textContent==='Review changes')?.dispatch('click');
    assert.match(text(container),/Deny legacy\.Exact\.Code — unavailable saved Operation/);
    assert.equal(descendants(container).find(item=>item.tag==='button'&&item.textContent==='Save changes')?.disabled,false);
});

test('Allow all and Read only preserve unavailable saved Operations until explicit Deny all',async()=>{
    for(const action of ['Allow all','Read only']){
        const container=new Element('main');
        const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),
            operations:[{code:'read',description:'Read data',group:'read'},{code:'write',description:'Write data',group:'write'}],
            listPolicies:()=>[{...consumers[0],policy:['read','legacy.Exact.Code']}],
            savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
        await editor.ready;
        descendants(container).find(item=>item.tag==='button'&&item.textContent===action)?.dispatch('click');
        assert.match(text(container),/legacy\.Exact\.Code — saved and retained/);
        assert.match(text(container),/unavailable saved/);
    }
});

test('identically named Consumers include Gate and Account context without exposing identifiers',async()=>{
    const records=[
        {...consumers[0],consumerName:'Shared name',officeName:'Office A',gateLabel:'https://north.example',
            officeMetadata:{gate:'gate-a',account:'account-a',officeCode:'work',source:'office-channel',observedAt:100},
            consumerMetadata:{name:'Shared name',source:'gate-account-api',observedAt:200}},
        {...consumers[0],context:{...consumers[0].context,gate:'gate-a',account:'account-b',consumer:'access-b'},consumerName:'Shared name',officeName:'Office A',
            gateLabel:'https://north.example',officeMetadata:{gate:'gate-a',account:'account-b',officeCode:'work',source:'office-channel',observedAt:101},
            consumerMetadata:{name:'Shared name',source:'gate-account-api',observedAt:201}},
        {...consumers[0],context:{...consumers[0].context,gate:'gate-b',account:'account-c',consumer:'access-c'},consumerName:'Shared name',officeName:'Office A',
            gateLabel:'https://south.example',officeMetadata:{gate:'gate-b',account:'account-c',officeCode:'work',source:'office-channel',observedAt:102},
            consumerMetadata:{name:'Shared name',source:'gate-account-api',observedAt:202}},
    ];
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),operations,listPolicies:()=>records,
        savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    const options=descendants(container).find(item=>item.tag==='select')?.children??[];
    assert.deepEqual(options.map(option=>option.textContent),[
        'Shared name · Gate https://north.example · Account relationship 1 · Consumer relationship 1',
        'Shared name · Gate https://north.example · Account relationship 2 · Consumer relationship 2',
        'Shared name · Gate https://south.example · Consumer relationship 3',
    ]);
    for(const option of options)assert.doesNotMatch(option.textContent,/gate-a|account-a|access-a|gate-b|account-b|access-b|account-c|access-c/);
    const technical=descendants(container).find(item=>item.tag==='details'&&item.className==='pde-policy-technical');
    assert.match(text(technical??new Element('#missing-technical')),/Last observed from gate-account-api at 1970\/01\/01 00:00:00 UTC/);
    assert.match(text(technical??new Element('#missing-technical')),/Last observed from office-channel at 1970\/01\/01 00:00:00 UTC/);
});

test('Default policy preserves multiple scoped Office Codes in its label and technical details',async()=>{
    const record={kind:'default',context:{deskId:'desk-id',office:'office-a'},officeNames:[
        {gate:'gate-a',account:'account-a',gateLabel:'https://north.example',officeCode:'work',source:'office-channel',observedAt:100},
        {gate:'gate-b',account:'account-b',gateLabel:'https://south.example',officeCode:'archive',source:'office-channel',observedAt:200},
    ],relationshipRevision:1,policy:['read']};
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),
        operations:[{code:'read',description:'Read data',inputSchema:{type:'object',properties:{query:{type:'string'}}},
            outputSchema:{type:'object',properties:{items:{type:'array'}}},effect:'Returns matching items.'}],
        listPolicies:()=>[record],savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    const select=descendants(container).find(item=>item.tag==='select');
    assert.equal(select?.children[0]?.textContent,'Default policy');
    const technical=descendants(container).find(item=>item.tag==='details'&&item.className==='pde-policy-technical');
    assert.match(text(technical??new Element('#missing-technical')),/Office Code.*work/);
    assert.match(text(technical??new Element('#missing-technical')),/Office Code.*archive/);
    assert.doesNotMatch(text(technical??new Element('#missing-technical')),/Purpose.*Read data/);
});

test('a changed attachment revision invalidates Default and Consumer reviews after refresh',async()=>{
    for(const initial of [
        {kind:'default',context:{deskId:'desk-id',office:'office-a'},relationshipRevision:1,policy:['read']},
        {...consumers[0],kind:'consumer',relationshipRevision:1,policy:['read']},
    ]){
        let current={...initial};
        const container=new Element('main');
        const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),
            operations:[{code:'read',description:'Read data',group:'read'},{code:'write',description:'Change data',group:'write'}],
            listPolicies:()=>[current],savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
        await editor.ready;
        const write=descendants(container).find(item=>item.tag==='input' && item.type==='checkbox'&&item.value==='write');
        assert.ok(write);write.checked=true;write.dispatch('change');
        descendants(container).find(item=>item.tag==='button'&&item.textContent==='Review changes')?.dispatch('click');
        assert.equal(descendants(container).find(item=>item.tag==='section'&&item.className==='pde-policy-review')?.hidden,false);
        current={...current,relationshipRevision:2};
        await editor.refresh({preserveStaged:true});
        assert.equal(descendants(container).find(item=>item.tag==='section'&&item.className==='pde-policy-review')?.hidden,true);
        assert.equal(descendants(container).find(item=>item.tag==='button'&&item.textContent==='Save changes')?.disabled,true);
    }
});

test('flat classification groups expose controls only for present Read, Write, or Unknown Operations',async()=>{
    for (const operations of /** @type {any[][]} */ ([
        [{code:'read',description:'Read data',group:'read'}],
        [{code:'write',description:'Write data',group:'write'}],
        [{code:'other',description:'Other operation'}],
    ])) {
        const container=new Element('main');
        const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),operations,
            listPolicies:()=>[{...consumers[0],policy:[]}],savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
        await editor.ready;
        const tree=descendants(container);
        const groupToggles=tree.filter(item=>item.attributes.role==='checkbox');
        assert.equal(groupToggles.length,1);
        assert.match(groupToggles[0].attributes['aria-label'],operations[0].group==='read'?/Read/:operations[0].group==='write'?/Write/:/Unknown/);
    }
});

test('review target identifies the captured Default or Consumer and Office',async()=>{
    const records=[
        {...consumers[0],kind:'consumer',consumerName:'Shared name',officeName:'Office A'},
        {...consumers[0],context:{...consumers[0].context,gate:'gate-b',account:'account-b',consumer:'access-b'},kind:'consumer',consumerName:'Shared name',officeName:'Office A'},
    ];
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),
        operations:[{code:'read',description:'Read data',group:'read'},{code:'write',description:'Write data',group:'write'}],
        listPolicies:()=>records,savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    const write=descendants(container).find(item=>item.tag==='input' && item.type==='checkbox'&&item.value==='write');
    assert.ok(write);write.checked=true;write.dispatch('change');
    descendants(container).find(item=>item.tag==='button'&&item.textContent==='Review changes')?.dispatch('click');
    const target=descendants(container).find(item=>item.className==='pde-policy-review-target');
    assert.equal(target?.textContent,'Target: Shared name · Consumer relationship 1 · Office A');
    assert.doesNotMatch(target?.textContent??'',/gate-a|account-a|access-a/);
});

test('local relationship recovery explanation appears in Relationship details',async()=>{
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),operations,
        listPolicies:()=>[consumers[0]],savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    const details=descendants(container).find(item=>item.tag==='details'&&item.className==='pde-policy-administration');
    assert.match(text(details??new Element('#missing-details')),/Removing this local relationship is separate from changing its Policy\. To deny Operations and keep the relationship, use Deny all\. A later valid Gate-admitted request can recreate the local relationship using the current Default Policy/);
});

test('the Policy editor reports unsaved drafts so the page can guard departure',async()=>{
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),
        operations:[{code:'read',description:'Read data',group:'read'},{code:'write',description:'Change data',group:'write'}],
        listPolicies:()=>[consumers[0]],savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    assert.equal(editor.hasUnsavedChanges(),false);
    const write=descendants(container).find(item=>item.tag==='input' && item.type==='checkbox'&&item.value==='write');
    assert.ok(write);write.checked=true;write.dispatch('change');
    assert.equal(editor.hasUnsavedChanges(),true);
    descendants(container).find(item=>item.tag==='button'&&item.textContent==='Cancel')?.dispatch('click');
    assert.equal(editor.hasUnsavedChanges(),false);
});

test('grouped editor search filters presentation while tri-state group actions cover the complete group',async()=>{
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),groupOperations:true,
        operations:[{code:'porkbun.list_domains',label:'List domains',description:'Read domain names.',group:'read'},
            {code:'porkbun.create_domain',label:'Create domain',description:'Create a domain.',group:'write'},
            {code:'lounge.search',label:'Search Lounge',description:'Search Lounge.',group:'read'}],
        listPolicies:()=>[{...consumers[0],policy:[]}],savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    const search=descendants(container).find(item=>item.tag==='input'&&item.type==='search');
    assert.ok(search);search.value='List domains';search.dispatch('input');
    const visibleCodes=descendants(container).filter(item=>item.tag==='strong').map(item=>item.textContent);
    assert.ok(visibleCodes.includes('list_domains'));
    assert.ok(!visibleCodes.includes('porkbun.create_domain'));
    const groupToggle=descendants(container).find(item=>item.attributes.role==='checkbox'&&item.attributes['aria-label']==='Allow all Operations in porkbun');
    assert.equal(groupToggle?.attributes['aria-checked'],'false');
    groupToggle?.dispatch('click');
    assert.equal(descendants(container).find(item=>item.attributes.role==='checkbox'&&item.attributes['aria-label']==='Allow all Operations in porkbun')?.attributes['aria-checked'],'true');
    const rowChecks=descendants(container).filter(item=>item.tag==='input'&&item.type==='checkbox');
    assert.deepEqual(rowChecks.map(item=>item.value),['porkbun.list_domains']);
    assert.deepEqual(descendants(container).filter(item=>item.tag==='button'&&item.textContent==='Review changes').length,1);
});

test('Collapse All closes visible groups without changing search or staged Policy',async()=>{
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),groupOperations:true,
        operations:[{code:'porkbun.list_domains',label:'List domains',description:'Read domain names.',group:'read'}],
        listPolicies:()=>[{...consumers[0],policy:[]}],savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    const search=descendants(container).find(item=>item.tag==='input'&&item.type==='search');
    assert.ok(search);search.value='domain';search.dispatch('input');
    const check=descendants(container).find(item=>item.tag==='input'&&item.type==='checkbox');
    assert.ok(check);check.checked=true;check.dispatch('change');
    const groups=descendants(container).filter(item=>item.tag==='details'&&(item.className==='pde-policy-service-group'||item.className==='pde-policy-classification-group'));
    assert.ok(groups.length>=2&&groups.every(item=>item.open));
    descendants(container).find(item=>item.tag==='button'&&item.attributes['aria-label']?.includes('Collapse all'))?.dispatch('click');
    assert.ok(groups.every(item=>!item.open));
    assert.equal(search.value,'domain');
    assert.equal(editor.hasUnsavedChanges(),true);
});

test('grouped mode nests independent Read, Write, and Unknown tri-state groups inside service groups',async()=>{
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),groupOperations:true,
        operations:[{code:'porkbun.list_domains',label:'List domains',description:'Read domain names.',group:'read'},
            {code:'porkbun.get_info',label:'Get info',description:'Read details.',group:'read'},
            {code:'porkbun.create_domain',label:'Create domain',description:'Create a domain.',group:'write'},
            {code:'lounge.search',label:'Search Lounge',description:'Search Lounge.'}],
        listPolicies:()=>[{...consumers[0],policy:['porkbun.list_domains']}],savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    const toggles=descendants(container).filter(item=>item.attributes.role==='checkbox');
    const getToggle=(/** @type {string} */ label)=>toggles.find(item=>item.attributes['aria-label']===label);
    const service=getToggle('Allow all Operations in porkbun');
    const read=getToggle('Allow all Read Operations in porkbun');
    const write=getToggle('Allow all Write Operations in porkbun');
    const unknown=getToggle('Allow all Unknown Operations in lounge');
    assert.equal(service?.attributes['aria-checked'],'mixed');
    assert.equal(read?.attributes['aria-checked'],'mixed');
    assert.equal(write?.attributes['aria-checked'],'false');
    assert.equal(unknown?.attributes['aria-checked'],'false');
    assert.ok(descendants(container).some(item=>item.tag==='details'&&item.className==='pde-policy-service-group'&&
        item.children.some(child=>child.className==='pde-policy-subgroups')));
    read?.dispatch('click');
    assert.deepEqual(descendants(container).filter(item=>item.tag==='input'&&item.type==='checkbox').map(item=>[item.value,item.checked]),[
        ['porkbun.list_domains',true],['porkbun.get_info',true],['porkbun.create_domain',false],['lounge.search',false],
    ]);
});

test('Operation Details opens independently with full code, title, classification, and description',async()=>{
    const container=new Element('main');
    const editor=mountPolicyEditor({container:/** @type {any} */ (container),document:/** @type {any} */ (document),groupOperations:true,
        operations:[{code:'porkbun.get_domain_info',label:'Get Domain Info',description:'Returns domain information.',group:'read',
            inputSchema:{type:'object',properties:{domain:{type:'string'}}},effect:'Read-only provider request.'}],
        listPolicies:()=>[{...consumers[0],policy:[]}],savePolicy:async input=>({status:'saved',operationCodes:[...input.codes]})});
    await editor.ready;
    const info=descendants(container).find(item=>item.tag==='button'&&item.attributes['aria-label']==='Details for porkbun.get_domain_info');
    assert.ok(info);info.dispatch('click');
    const dialog=descendants(container).find(item=>item.tag==='dialog');
    assert.equal(dialog?.open,true);
    assert.match(text(dialog??new Element('#missing-dialog')),/Get Domain Info/);
    assert.match(text(dialog??new Element('#missing-dialog')),/porkbun\.get_domain_info/);
    assert.equal(descendants(container).find(item=>item.className==='pde-policy-operation')?.children[0]?.children[0]?.children[1]?.textContent,'get_domain_info');
    assert.match(text(dialog??new Element('#missing-dialog')),/Read-only provider request/);
    assert.match(text(dialog??new Element('#missing-dialog')),/domain information/);
    descendants(container).find(item=>item.tag==='button'&&item.attributes['aria-label']==='Close Operation details')?.dispatch('click');
    assert.equal(dialog?.open,false);
});
