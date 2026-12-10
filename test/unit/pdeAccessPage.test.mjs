import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPdeAccessPage} from '../../web/pdeAccessPage.mjs';

class Element {
    /** @type {string} */ tag;
    /** @type {Element[]} */ children=[];
    /** @type {Record<string,string>} */ attributes={};
    /** @type {Record<string,(...args:any[])=>any>} */ listeners={};
    /** @type {any} */ textContent='';
    /** @type {any} */ value;
    /** @type {any} */ checked;
    /** @type {boolean} */ disabled=false;
    /** @param {string} tag */
    constructor(tag) {this.tag=tag;}
    /** @param {string} key @param {string} value */
    setAttribute(key,value){this.attributes[key]=value;}
    /** @param {string} key */
    getAttribute(key){return this.attributes[key]??null;}
    /** @param {...any} children */
    append(...children){this.children.push(...children);}
    /** @param {...any} children */
    replaceChildren(...children){this.children=[...children];}
    /** @param {string} selector */
    querySelector(selector){return this.find(item=>selector==='[data-pde-status]'&&item.getAttribute?.('data-pde-status')!==null);}
    /** @param {string} name @param {(...args:any[])=>any} listener */
    addEventListener(name,listener){this.listeners[name]=listener;}
    /** @param {string} tag */
    findAll(tag){return this.walk().filter(item=>item.tag===tag);}
    /** @param {(item:Element)=>boolean} predicate */
    find(predicate){return this.walk().find(predicate)??null;}
    /** @returns {Element[]} */
    walk(){return [this,...this.children.filter(child=>child instanceof Element).flatMap(child=>child.walk())];}
}

test('Default Exposition can be saved repeatedly without mutating the frozen Runtime snapshot',async()=>{
    /** @type {any[]} */ const calls=[];
    const attachment=Object.freeze({office:'office-1',label:'Office',relationshipRevision:12,
        defaultExposition:Object.freeze(['read'])});
    const state=Object.freeze({status:'available',operations:Object.freeze([
        Object.freeze({code:'read',description:'Read data'}),Object.freeze({code:'write',description:'Change data'}),
    ]),attachments:Object.freeze([attachment])});
    const section=new Element('section');
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),createTextNode:(/** @type {string} */ text)=>({tag:'#text',textContent:text})});
    const capabilities={readLocalInstallation:async()=>state,mountPolicyEditor:()=>({refresh:async()=>{}}),
        saveDefaultExposition:async(/** @type {any} */ request)=>{calls.push(request);return {status:'saved'};}};
    const page=mountPdeAccessPage({document,section:/** @type {any} */ (section),capabilities,resource:{operations:state.operations}});
    await page.refresh();
    const inputs=section.findAll('input'),save=section.findAll('button')[0];
    const result=section.findAll('p').filter(item=>item.getAttribute('data-pde-status')!==null).at(-1);
    assert.ok(result);

    inputs[0].checked=false;inputs[1].checked=true;
    await save.listeners.click();
    assert.equal(result.textContent,'Default Exposition saved.');
    assert.deepEqual(calls[0],{office:'office-1',expected:['read'],codes:['write'],expectedRelationshipRevision:12});

    inputs[0].checked=true;inputs[1].checked=false;
    await save.listeners.click();
    assert.equal(result.textContent,'Default Exposition saved.');
    assert.deepEqual(calls[1],{office:'office-1',expected:['write'],codes:['read'],expectedRelationshipRevision:12});
    assert.deepEqual(attachment.defaultExposition,['read']);
});
