import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPdeOverviewPage} from '../../web/pdeOverviewPage.mjs';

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

test('overview shows scoped local state without exposing attachment identity or implying live authority',async()=>{
    const office='123e4567-e89b-42d3-a456-426614174000';
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:null});
    const section=new Element('section');
    const page=mountPdeOverviewPage({document,section:/** @type {any} */ (section),resource:{name:'Echo'},capabilities:{
        readLocalInstallation:async()=>({status:'available',scope:'office',office,observedAt:'2026-12-01T10:00:00Z',
            officeOptions:[{office,officeDisplayName:'Work Office'},{office:'123e4567-e89b-42d3-a456-426614174002',officeDisplayName:'Home Office'}],
            attachments:[{office,desk:'echo',label:'Private desk label'}],deskAttachments:[{office,label:'Private desk label'},
                {office:'123e4567-e89b-42d3-a456-426614174002',label:'Home'}],trustedGates:[{id:'gate-private-id',origin:'https://gate.example'}],
            deskConsumers:[{office,name:'Mira',policyCount:2},{office:'123e4567-e89b-42d3-a456-426614174002',name:null,policyCount:1}],
            consumers:[{office,name:'Mira',policyCount:2}],
            policies:{activeEntries:2,configuredOperationAssignments:5},observations:{invocations:'unavailable'}}),
    }});
    await page.refresh();
    const visible=section.walk().map(item=>item.textContent).filter(value=>typeof value==='string').join(' ');
    assert.match(visible,/2026\/12\/01 10:00:00 UTC/);
    assert.match(visible,/Local Desk state/);
    assert.match(visible,/Selected Office · Work Office/);
    assert.match(visible,/2 active local Consumer Policies across known Offices · 5 configured Operation choices/);
    assert.match(visible,/2 active local Consumer Policies are associated with this Office/);
    assert.match(visible,/Saved Offices\s+Work Office\s+Home Office/);
    assert.match(visible,/2 saved Office relationships are known to this Desk/);
    assert.match(visible,/Known Consumers\s+Mira · Work Office\s+Consumer name unavailable · Home Office/);
    assert.match(visible,/Trusted Gates\s+https:\/\/gate\.example/);
    assert.match(visible,/Saved attachment and trust records do not prove a live connection or Gate Permission\. Resource readiness is separate/);
    assert.match(visible,/Observation details\s+Source: Desk Runtime Owner/);
    assert.doesNotMatch(visible,new RegExp(office));
    assert.doesNotMatch(visible,/Private desk label/,'the Desk-assigned label is not an Office name');
    assert.doesNotMatch(visible,/gate-private-id/,'Gate identifiers stay in the contextual technical view');
    assert.doesNotMatch(visible,/Manage access|Open Echo|Activity/,'the shared navigator owns PDE and Resource navigation');
});

test('invalid Office selection reports recovery through the shared selector',async()=>{
    const office='123e4567-e89b-42d3-a456-426614174001';
    const location={hash:'#office=unknown',pathname:'/pde/overview',search:''};
    const view={location,history:{replaceState(/** @type {any} */ _state,/** @type {string} */ _title,/** @type {string} */ url){location.hash=new URL(url,'https://desk.test').hash;}}};
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:view});
    const section=new Element('section');
    /** @type {string[]} */ const changed=[];
    let recover=false;
    const page=mountPdeOverviewPage({document,section:/** @type {any} */ (section),resource:{name:'Echo'},
        officeContextSelectionChanged:hash=>changed.push(hash),capabilities:{readLocalInstallation:async()=>recover
            ?{status:'available',scope:'office',office,attachments:[{office}],policies:{activeEntries:0,configuredOperationAssignments:0}}
            :{status:'unavailable',scope:'office',officeOptions:[{office,officeName:'Work'}]},
        }});
    await page.refresh();
    assert.match(section.walk().map(item=>item.textContent).join(' '),/shared Office selector to choose a saved Office or return to the Desk-wide view/);
    assert.equal(section.walk().some(item=>item.tag==='select'),false,'Overview has no duplicate page-local selector');
});

test('overlapping Overview reads cannot restore an older invalid scope',async()=>{
    const office='123e4567-e89b-42d3-a456-426614174003';
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:null});
    const section=new Element('section');
    /** @type {((value:any)=>void)[]} */ const resolves=[];
    const page=mountPdeOverviewPage({document,section:/** @type {any} */ (section),resource:{name:'Echo'},capabilities:{
        readLocalInstallation:()=>new Promise(resolve=>resolves.push(resolve)),
    }});
    const first=page.refresh(),second=page.refresh();
    resolves[1]({status:'available',scope:'office',office,officeOptions:[{office,officeName:'Work'}],attachments:[{office}],
        policies:{activeEntries:1,configuredOperationAssignments:2},observedAt:'2026-12-01T10:00:00.000Z'});
    await second;
    resolves[0]({status:'unavailable',scope:'office',officeOptions:[{office,officeName:'Work'}]});
    await first;
    assert.equal(section.walk().some(item=>item.tag==='select'),false);
    assert.match(section.walk().map(item=>item.textContent).join(' '),/Local Desk state/);
});

test('overview uses correct singular and plural agreement for Office Policy and Operation counts',async()=>{
    const office='123e4567-e89b-42d3-a456-426614174000';
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:null});
    const section=new Element('section');
    const page=mountPdeOverviewPage({document,section:/** @type {any} */ (section),resource:{name:'Echo'},capabilities:{
        readLocalInstallation:async()=>({status:'available',scope:'office',office,officeOptions:[{office,officeDisplayName:'Work Office'}],
            attachments:[{office}],deskAttachments:[{office}],consumers:[],deskConsumers:[],trustedGates:[],
            policies:{activeEntries:1,configuredOperationAssignments:1},deskPolicies:{activeEntries:0,configuredOperationAssignments:0}}),
    }});
    await page.refresh();
    const visible=section.walk().map(item=>item.textContent).filter(value=>typeof value==='string').join(' ');
    assert.match(visible,/0 active local Consumer Policies across known Offices · 0 configured Operation choices/);
    assert.match(visible,/1 saved Office relationship is known to this Desk/);
    assert.match(visible,/1 active local Consumer Policy is associated with this Office/);
    assert.doesNotMatch(visible,/1 active local Consumer Policy are/);
});
