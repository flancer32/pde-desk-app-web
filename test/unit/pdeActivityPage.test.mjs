import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPdeActivityPage} from '../../web/pdeActivityPage.mjs';

class Element {
    /** @type {string} */ tag;
    /** @type {Element[]} */ children=[];
    /** @type {Record<string,string>} */ attributes={};
    /** @type {Record<string,Function>} */ listeners={};
    /** @type {any} */ textContent='';
    /** @type {any} */ value='';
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

test('Activity shows only bounded Desk outcome observations without attribution or technical IDs',async()=>{
    const invocationId='request-id:private';
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:null});
    const section=new Element('section');
    const page=mountPdeActivityPage({document,section:/** @type {any} */ (section),capabilities:{
        readLocalInstallation:async()=>({status:'available',scope:'standalone',observations:{invocations:'unavailable'}}),
        readLocalDiagnostics:async()=>({status:'available',records:[
            {component:'desk.runtime',stage:'resource.result',outcome:'success',time:'2026-12-01T10:00:00.000Z',invocationId},
            {component:'desk.runtime',stage:'resource.result',outcome:'unknown',time:'2026-12-01T11:00:00.000Z',invocationId},
            {component:'desk.runtime',stage:'invocation.response',outcome:'success',time:'2026-12-01T12:00:00.000Z'},
            {component:'telegram',stage:'telegram.resource',outcome:'success',time:'2026-12-01T13:00:00.000Z'},
        ]}),
    }});
    await page.refresh();
    const rows=section.walk().filter(item=>item.tag==='li');
    assert.equal(rows.length,2,'only Desk resource.result observations are shown');
    const visible=section.walk().map(item=>item.textContent).filter(value=>typeof value==='string').join(' ');
    assert.match(visible,/2026\/12\/01 11:00:00 UTC/);
    assert.match(visible,/unknown outcome/);
    assert.match(visible,/completed successfully/);
    assert.match(visible,/Consumer and Operation attribution is unavailable/);
    assert.equal(visible.includes(invocationId),false,'Invocation identifiers are not part of human-readable activity');
});

test('Activity never presents partition-wide observations as selected Office activity',async()=>{
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:null});
    const section=new Element('section');let diagnosticsRead=0;
    const page=mountPdeActivityPage({document,section:/** @type {any} */ (section),capabilities:{
        readLocalInstallation:async()=>({status:'available',scope:'office',office:'office-id'}),
        readLocalDiagnostics:async()=>{diagnosticsRead++;return {status:'empty',records:[]};},
    }});
    await page.refresh();
    assert.equal(diagnosticsRead,0);
    assert.match(section.walk().map(item=>item.textContent).join(' '),/do not verify their Office attribution/);
});

test('overlapping Activity refreshes keep only the latest local observations',async()=>{
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:null});
    const section=new Element('section');
    /** @type {((value:any)=>void)[]} */ const resolves=[];
    const page=mountPdeActivityPage({document,section:/** @type {any} */ (section),capabilities:{
        readLocalInstallation:()=>new Promise(resolve=>resolves.push(resolve)),
        readLocalDiagnostics:async()=>({status:'available',records:[{component:'desk.runtime',stage:'resource.result',outcome:'success',time:'2026-12-01T10:00:00.000Z'}]}),
    }});
    const first=page.refresh(),second=page.refresh();
    resolves[1]({status:'available',scope:'standalone'});await second;
    resolves[0]({status:'available',scope:'standalone'});await first;
    assert.equal(section.walk().filter(item=>item.tag==='li').length,1);
});
