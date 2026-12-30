import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPdeConnectionsPage} from '../../web/pdeConnectionsPage.mjs';

class Element {
    /** @type {string} */ tag;
    /** @type {Element[]} */ children=[];
    /** @type {Record<string,string>} */ attributes={};
    /** @type {Record<string,Function>} */ listeners={};
    /** @type {any} */ textContent='';
    /** @type {any} */ value='';
    /** @type {boolean} */ hidden=false;
    /** @type {boolean} */ open=false;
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

test('Settings keeps Office and Gate identifiers behind deliberate details',async()=>{
    const office='123e4567-e89b-42d3-a456-426614174002',gate='gate-identity',officeFingerprint='office-fingerprint',gateFingerprint='gate-fingerprint';
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:null});
    const section=new Element('section');
    const page=mountPdeConnectionsPage({document,section:/** @type {any} */ (section),capabilities:{
        readLocalInstallation:async()=>({status:'available',scope:'standalone',
            officeOptions:[{office,officeName:'Work Office'}],
            trustedGates:[{id:gate,origin:'https://gate.example',fingerprint:gateFingerprint,publicKey:{kty:'OKP',x:'key'}}],
            attachments:[{office,desk:'echo',label:'Desk Label',origin:'https://office.example',fingerprint:officeFingerprint,
                publicKey:{kty:'OKP',x:'key'},relationshipRevision:1}],
        }),mountDiagnostics:()=>({refresh:async()=>({status:'empty',count:0})}),
    }});
    await page.refresh();
    const articleRows=section.walk().filter(item=>item.tag==='article');
    const ordinary=articleRows.flatMap(row=>row.children.filter(child=>child.tag==='p').map(child=>child.textContent)).join(' ');
    assert.match(ordinary,/Trusted Gate at https:\/\/gate\.example/);
    assert.match(ordinary,/Work Office/);
    assert.doesNotMatch(ordinary,new RegExp(`${office}|${gate}|${officeFingerprint}|${gateFingerprint}|Desk Label`));
    const disclosed=section.walk().filter(item=>item.tag==='details').map(item=>item.walk().map(child=>child.textContent).join(' ')).join(' ');
    assert.match(disclosed,new RegExp(office));
    assert.match(disclosed,new RegExp(gateFingerprint));
});

test('Settings separates Desk-wide relationships and selected Office settings',async()=>{
    const office='123e4567-e89b-42d3-a456-426614174002';
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:null});
    const section=new Element('section');
    const page=mountPdeConnectionsPage({document,section:/** @type {any} */ (section),capabilities:{
        readLocalInstallation:async()=>({status:'available',scope:'office',office,officeOptions:[{office,officeDisplayName:'Work Office'}],
            attachments:[{office,relationshipRevision:1}],deskAttachments:[{office,relationshipRevision:1}],trustedGates:[]}),
        mountDiagnostics:()=>({refresh:async()=>({status:'empty',count:0})}),
    }});
    await page.refresh();
    const text=section.walk().map(item=>item.textContent).join(' ');
    assert.match(text,/Desk-wide Office relationships remain listed below/);
    assert.match(text,/Selected Office settings/);
    assert.match(text,/Office-scoped Default Exposition and Consumer Policies are available under Access/);
});

test('invalid Office context hides settings data and closes partition-wide diagnostics',async()=>{
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:null});
    const section=new Element('section');let status='available',diagnosticMounts=0;
    const page=mountPdeConnectionsPage({document,section:/** @type {any} */ (section),capabilities:{
        readLocalInstallation:async()=>status==='available'
            ?{status:'available',scope:'standalone',trustedGates:[{id:'gate'}],attachments:[]}
            :{status:'unavailable',scope:'office',officeOptions:[{office:'office',officeName:'Work'}]},
        mountDiagnostics:()=>{diagnosticMounts++;return {refresh:async()=>({status:'available',count:1})};},
    }});
    await page.refresh();
    const disclosure=section.walk().find(item=>item.tag==='details');
    assert.ok(disclosure);
    disclosure.open=true;disclosure.listeners.toggle();
    assert.equal(diagnosticMounts,1);
    status='unavailable';await page.refresh();
    const groups=section.walk().filter(item=>item.tag==='section'&&item.children.some(child=>child.tag==='h3'));
    assert.ok(groups.every(item=>item.hidden));
    assert.equal(disclosure.open,false);
    assert.equal(diagnosticMounts,1);
    assert.match(section.walk().map(item=>item.textContent).join(' '),/shared Office context selector/);
});
