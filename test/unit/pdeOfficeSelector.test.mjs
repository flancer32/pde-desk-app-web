import test from 'node:test';
import assert from 'node:assert/strict';
import {mountOfficeSelector} from '../../web/pdePageView.mjs';

class Element {
    tag;children=[];attributes={};listeners={};textContent='';value='';disabled=false;className='';parent=null;
    constructor(tag){this.tag=tag;}
    setAttribute(name,value){this.attributes[name]=value;}
    addEventListener(name,listener){this.listeners[name]=listener;}
    append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
    replaceChildren(...children){this.children=[];this.append(...children);}
    insertBefore(child){child.parent=this;this.children.unshift(child);}
}

const officeA='123e4567-e89b-42d3-a456-426614174000';
const officeB='123e4567-e89b-42d3-a456-426614174001';

test('shared Office selector handles no selection, selection, switching, return and unknown UUID',async()=>{
    const location={hash:'',pathname:'/pde/overview',search:''};
    const view={location,history:{replaceState(_state,_title,url){location.hash=new URL(url,'https://desk.test').hash;}}};
    const document={createElement:tag=>new Element(tag),defaultView:view};
    const root=new Element('main');let refreshed=0;
    let state={status:'available',scope:'standalone',officeOptions:[{office:officeA,officeName:'Work'},{office:officeB,officeName:'Home'}]};
    const selector=mountOfficeSelector({document,container:root,capabilities:{readLocalInstallation:async()=>state},onSelectionChange:()=>refreshed++});
    await selector.refresh();
    const select=root.children[0].children[0].children[0];
    assert.equal(select.value,'');
    assert.equal(root.children[0].children[1].textContent,'');
    select.value=officeA;select.listeners.change();
    assert.equal(location.hash,`#office=${officeA}`);
    assert.equal(refreshed,1);
    state={status:'available',scope:'office',office:officeA,officeOptions:[{office:officeA,officeName:'Work'},{office:officeB,officeName:'Home'}]};
    await selector.refresh();
    assert.equal(select.value,officeA);
    assert.match(root.children[0].children[1].textContent,/Desk-wide view with details for Work/);
    select.value=officeB;select.listeners.change();
    assert.equal(location.hash,`#office=${officeB}`);
    select.value='';select.listeners.change();
    assert.equal(location.hash,'');
    location.hash='#office=123e4567-e89b-42d3-a456-426614174099';
    await selector.refresh();
    assert.equal(select.value,'__unknown_office__');
    assert.match(root.children[0].children[1].textContent,/unknown to this Desk/);
    select.value='';select.listeners.change();
    assert.equal(location.hash,'','the explicit general option clears an unknown selection');
});

test('shared Office selector keeps unknown and empty-list recovery explicit',async()=>{
    const location={hash:'#office=',pathname:'/pde/access',search:''};
    const view={location,history:{replaceState(_state,_title,url){location.hash=new URL(url,'https://desk.test').hash;}}};
    const document={createElement:tag=>new Element(tag),defaultView:view};
    const root=new Element('main');
    const selector=mountOfficeSelector({document,container:root,capabilities:{readLocalInstallation:async()=>({status:'unavailable',scope:'office',officeOptions:[]})},onSelectionChange(){}});
    await selector.refresh();
    const select=root.children[0].children[0].children[0];
    assert.equal(select.disabled,false,'return to general view remains available without Office choices');
    assert.equal(select.value,'__unknown_office__');
    assert.match(root.children[0].children[1].textContent,/empty or malformed/);
    select.value='';select.listeners.change();
    assert.equal(location.hash,'');
});

test('shared Office selection preserves staged Access Policy when target change is refused',async()=>{
    const location={hash:'#office='+officeA,pathname:'/pde/overview',search:''};
    const view={location,history:{replaceState(_state,_title,url){location.hash=new URL(url,'https://desk.test').hash;}}};
    const document={createElement:tag=>new Element(tag),defaultView:view};
    const root=new Element('main');let allow=false;
    const selector=mountOfficeSelector({document,container:root,capabilities:{readLocalInstallation:async()=>({status:'available',scope:'office',office:officeA,
        officeOptions:[{office:officeA,officeName:'Work'},{office:officeB,officeName:'Home'}]})},onSelectionChange(){},beforeSelectionChange:()=>allow});
    await selector.refresh();
    const select=root.children[0].children[0].children[0];
    select.value=officeB;select.listeners.change();
    assert.equal(location.hash,`#office=${officeA}`);
    allow=true;select.value=officeB;select.listeners.change();
    assert.equal(location.hash,`#office=${officeB}`);
});
