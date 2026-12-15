import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPdeInstallationPage} from '../../web/pdeInstallationPage.mjs';

class Element {
    /** @type {string} */ tag;
    /** @type {Element[]} */ children=[];
    /** @type {Record<string,string>} */ attributes={};
    /** @type {Record<string,Function>} */ listeners={};
    /** @type {any} */ textContent='';
    /** @type {any} */ value='';
    /** @type {boolean} */ disabled=false;
    /** @type {boolean} */ hidden=false;
    /** @param {string} tag */ constructor(tag){this.tag=tag;}
    /** @param {string} name @param {string} value */ setAttribute(name,value){this.attributes[name]=value;}
    /** @param {string} name */ getAttribute(name){return this.attributes[name]??null;}
    /** @param {...Element} children */ append(...children){this.children.push(...children);}
    /** @param {...Element} children */ replaceChildren(...children){this.children=[...children];}
    /** @param {string} name @param {Function} listener */ addEventListener(name,listener){this.listeners[name]=listener;}
    /** @param {string} selector */ querySelector(selector){return this.find(item=>selector==='[data-pde-status]'&&item.getAttribute('data-pde-status')!==null);}
    /** @returns {Element[]} */ walk(){return [this,...this.children.flatMap(item=>item.walk())];}
    /** @param {(item:Element)=>boolean} predicate */ find(predicate){return this.walk().find(predicate)??null;}
}

test('Installation reset stays disabled until an available owner read completes',async()=>{
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:null});
    const section=new Element('section');
    /** @type {((value:any)=>void)[]} */ const resolves=[];let fail=false;
    const page=mountPdeInstallationPage({document,section:/** @type {any} */ (section),capabilities:{
        getAdminAvailability:()=>({policy:{available:true}}),
        readLocalInstallation:()=>fail?Promise.reject(Error('unavailable')):new Promise(resolve=>resolves.push(resolve)),
        resetDeskInstallation:async()=>({status:'cancelled'}),
    }});
    const reset=section.walk().find(item=>item.tag==='button');
    assert.ok(reset?.disabled);
    const first=page.refresh();
    assert.ok(reset?.disabled);
    resolves[0]({status:'available',scope:'standalone',installation:{id:'local-id'}});await first;
    assert.equal(reset?.disabled,false);
    fail=true;
    await page.refresh();
    assert.equal(reset?.disabled,true,'a failed owner read does not re-enable reset');
});
