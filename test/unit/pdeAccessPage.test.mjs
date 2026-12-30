import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPdeAccessPage} from '../../web/pdeAccessPage.mjs';

class Element {
    /** @type {string} */ tag;
    /** @type {Element[]} */ children=[];
    /** @type {Record<string,string>} */ attributes={};
    /** @type {Record<string,(...args:any[])=>any>} */ listeners={};
    /** @type {any} */ textContent='';
    /** @type {any} */ value='';
    /** @type {boolean} */ disabled=false;
    /** @param {string} tag */
    constructor(tag) {this.tag=tag;}
    /** @param {string} key @param {string} value */
    setAttribute(key,value){this.attributes[key]=value;}
    /** @param {string} key */
    getAttribute(key){return this.attributes[key]??null;}
    /** @param {...any} children */
    append(...children){this.children.push(...children);}
    /** @param {any} child @param {any} reference */
    insertBefore(child,reference){const index=this.children.indexOf(reference);if(index<0)throw Error('Reference child missing');this.children.splice(index,0,child);}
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

test('Access requires the shared Office context before mounting the shared editor',async()=>{
    const offices=[{office:'office-1',officeName:'North Office'},{office:'office-2',officeName:'South Office'}];
    const location={hash:'#office=office-1',pathname:'/pde/access',search:''};
    /** @type {Record<string,Function>} */ const windowListeners={};
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),
        createTextNode:(/** @type {string} */ text)=>({tag:'#text',textContent:text}),
        defaultView:{location,history:{replaceState:(/** @type {any} */ _state,/** @type {string} */ _title,/** @type {string} */ url)=>{location.hash=new URL(url,'https://desk.test').hash;}},
            addEventListener:(/** @type {string} */ name,/** @type {Function} */ listener)=>windowListeners[name]=listener}});
    const section=new Element('section');
    /** @type {{current:any}} */ const editorOptions={current:null};
    /** @type {{current:any}} */ const editorRefreshOptions={current:null};
    /** @type {string[]} */ const acceptedHashes=[];
    let dirty=false;
    const state=()=>({status:'available',scope:location.hash?'office':'standalone',office:location.hash?'office-1':null,
        attachments:location.hash?[offices[0]]:offices,officeOptions:offices});
    const capabilities={readLocalInstallation:async()=>state(),mountPolicyEditor:(/** @type {any} */ options)=>{
        editorOptions.current=options;
        return {refresh:async(/** @type {any} */ refreshOptions)=>{editorRefreshOptions.current=refreshOptions;},
            prepareTargetChange:()=>true,hasUnsavedChanges:()=>dirty};
    }};
    const page=mountPdeAccessPage({document,section:/** @type {any} */ (section),capabilities,resource:{},
        officeContextSelectionChanged:(/** @type {string} */ hash)=>acceptedHashes.push(hash)});
    await page.refresh();
    assert.equal(section.querySelector('[data-pde-status]')?.textContent,'','Available Access state exposes no routine status prose.');
    assert.ok(!section.findAll('p').some(item=>/Gate may create it again/iu.test(item.textContent)));
    assert.equal(/** @type {any} */ (editorOptions.current).includeDefaultPolicy,true);
    dirty=true;
    let prevented=false;
    const leaveEvent={preventDefault(){prevented=true;},returnValue:undefined};
    windowListeners.beforeunload?.(leaveEvent);
    assert.equal(prevented,true);
    assert.equal(leaveEvent.returnValue,'');

    dirty=false;
    offices[0].officeName='Renamed Office';
    await page.refresh();
    assert.equal(section.findAll('select').length,0,'Access uses the common selector mounted by the PDE shell');
});

test('Access mounts and runs the Resource catalogue refresh action',async()=>{
    const section=new Element('section');let refreshes=0;
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:null});
    const page=mountPdeAccessPage({document,section:/** @type {any} */ (section),resource:{refreshOperationCatalog:async()=>{refreshes++;return null;}},
        capabilities:{readLocalInstallation:async()=>({status:'available',scope:'standalone',officeOptions:[],attachments:[]})}});
    await page.refresh();
    const button=section.findAll('button')[0];
    assert.ok(button,'catalogue refresh control mounts even when no Office is selected');
    await button.listeners.click();
    assert.equal(refreshes,1);
    assert.equal(button.disabled,false);
    assert.match(section.findAll('p').map(item=>item.textContent).join(' '),/Operation catalogue refreshed/);
});

test('Access remounts the Policy editor when the shared Office selection changes',async()=>{
    const offices=[{office:'office-1',officeName:'North Office'},{office:'office-2',officeName:'South Office'}];
    const location={hash:'#office=office-1',pathname:'/pde/access',search:''};
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),defaultView:{location,addEventListener(){}}});
    const section=new Element('section');/** @type {string[]} */ const mountedOffice=[];
    const page=mountPdeAccessPage({document,section:/** @type {any} */ (section),resource:{},capabilities:{
        readLocalInstallation:async()=>({status:'available',scope:'office',office:location.hash.slice('#office='.length),officeOptions:offices,
            attachments:[offices.find(item=>item.office===location.hash.slice('#office='.length))]}),
        mountPolicyEditor:()=>{mountedOffice.push(location.hash);return {refresh:async()=>{},prepareTargetChange:()=>true};},
    }});
    await page.refresh();
    location.hash='#office=office-2';
    await page.refresh();
    assert.deepEqual(mountedOffice,['#office=office-1','#office=office-2']);
});

test('Access with no Office selection asks for the shared selector',async()=>{
    const offices=[{office:'office-1',officeNames:[
        {officeName:'work',gate:'gate-a',account:'account-a',source:'office-channel',observedAt:1},
        {officeName:'archive',gate:'gate-b',account:'account-b',source:'office-channel',observedAt:2},
    ]}];
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),
        createTextNode:(/** @type {string} */ text)=>({tag:'#text',textContent:text}),
        defaultView:{location:{hash:'',pathname:'/pde/access',search:''},history:{replaceState(){}},addEventListener(){}}});
    const section=new Element('section');
    const capabilities={readLocalInstallation:async()=>({status:'available',scope:'standalone',officeOptions:offices,attachments:offices}),
        mountPolicyEditor:()=>({refresh:async()=>{},prepareTargetChange:()=>true})};
    const page=mountPdeAccessPage({document,section:/** @type {any} */ (section),capabilities,resource:{}});
    await page.refresh();
    assert.equal(section.findAll('select').length,0);
    assert.match(section.findAll('p').map(item=>item.textContent).join(' '),/shared Office context selector/);
});

test('Access does not duplicate the common Office selector when several Offices exist',async()=>{
    const offices=[{office:'office-1',officeName:'work'},{office:'office-2',officeName:'work'}];
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),
        createTextNode:(/** @type {string} */ text)=>({tag:'#text',textContent:text}),
        defaultView:{location:{hash:'',pathname:'/pde/access',search:''},history:{replaceState(){}},addEventListener(){}}});
    const section=new Element('section');
    const capabilities={readLocalInstallation:async()=>({status:'available',scope:'standalone',officeOptions:offices,attachments:offices})};
    const page=mountPdeAccessPage({document,section:/** @type {any} */ (section),capabilities,resource:{}});
    await page.refresh();
    assert.equal(section.findAll('select').length,0);
});

test('temporary Runtime unavailability keeps the staged Access draft guarded',async()=>{
    const office='office-1',location={hash:'#office=office-1',pathname:'/pde/access',search:''};
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),
        createTextNode:(/** @type {string} */ text)=>({tag:'#text',textContent:text}),
        defaultView:{location,history:{replaceState(){}},addEventListener:(/** @type {string} */ _name,/** @type {Function} */ listener)=>windowListeners.beforeunload=listener}});
    const section=new Element('section'),officeOptions=[{office,officeName:'work'}];
    /** @type {Record<string,Function>} */ const windowListeners={};
    let status='available',dirty=true,mounts=0,refreshes=0;
    const capabilities={readLocalInstallation:async()=>status==='available'
        ?{status:'available',scope:'office',office,officeOptions,attachments:officeOptions}
        :{status:'unavailable'},
    mountPolicyEditor:()=>{mounts++;return {refresh:async()=>{refreshes++;},prepareTargetChange:()=>true,hasUnsavedChanges:()=>dirty};}};
    const page=mountPdeAccessPage({document,section:/** @type {any} */ (section),capabilities,resource:{}});
    await page.refresh();
    status='unavailable';
    await page.refresh();
    assert.equal(mounts,1);
    assert.equal(refreshes,1);
    let prevented=false;
    windowListeners.beforeunload?.({preventDefault(){prevented=true;},returnValue:undefined});
    assert.equal(prevented,true);
});

test('temporary Office state loss keeps the current editor and draft for recovery',async()=>{
    const office='office-1',location={hash:'#office=office-1',pathname:'/pde/access',search:''};
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),
        createTextNode:(/** @type {string} */ text)=>({tag:'#text',textContent:text}),
        defaultView:{location,history:{replaceState(){}},addEventListener(){}}});
    const section=new Element('section'),officeOptions=[{office,officeName:'work'}];
    let available=true,mounts=0;
    /** @type {any} */ let refreshOptions;
    const capabilities={readLocalInstallation:async()=>available
        ?{status:'available',scope:'office',office,officeOptions,attachments:officeOptions}
        :{status:'unavailable',scope:'office',office,officeOptions},
    mountPolicyEditor:()=>{mounts++;return {refresh:async(/** @type {any} */ options)=>{refreshOptions=options;},
        replaceOperations:()=>{},prepareTargetChange:()=>true,hasUnsavedChanges:()=>true};}};
    const page=mountPdeAccessPage({document,section:/** @type {any} */ (section),capabilities,resource:{}});
    await page.refresh();
    available=false;await page.refresh();
    available=true;await page.refresh();
    assert.equal(mounts,1);
    assert.equal(refreshOptions.preserveStaged,true);
    assert.equal(refreshOptions.resetSelection,false);
});

test('unknown initial Office selection stays blocked until explicit recovery',async()=>{
    const offices=[{office:'office-1',officeName:'North Office'},{office:'office-2',officeName:'South Office'}];
    const location={hash:'#office=unknown',pathname:'/pde/access',search:''};
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),
        createTextNode:(/** @type {string} */ text)=>({tag:'#text',textContent:text}),
        defaultView:{location,history:{replaceState:(/** @type {any} */ _state,/** @type {string} */ _title,/** @type {string} */ url)=>{location.hash=new URL(url,'https://desk.test').hash;}},addEventListener:()=>{}}});
    const section=new Element('section');
    let mounts=0;
    const capabilities={readLocalInstallation:async()=>location.hash==='#office=unknown'
        ? {status:'unavailable',scope:'office',officeOptions:offices}
        : {status:'available',scope:'office',attachments:[offices[1]],officeOptions:offices},
    mountPolicyEditor:()=>{mounts++;return {refresh:async()=>{},prepareTargetChange:()=>true};}};
    const page=mountPdeAccessPage({document,section:/** @type {any} */ (section),capabilities,resource:{}});
    await page.refresh();
    assert.equal(mounts,0);
    assert.match(section.findAll('p')[0]?.textContent??'',/unknown|unavailable/iu);
    assert.equal(section.findAll('select').length,0,'the shared selector owns explicit recovery');
    assert.match(section.findAll('p').map(item=>item.textContent).join(' '),/shared Office context selector/);
    assert.equal(mounts,0);
});

test('duplicate Office fragments show an unselected recovery prompt even when one known Office matches',async()=>{
    const offices=[{office:'office-1',officeName:'North Office'}];
    const location={hash:'#office=office-1&office=unknown',pathname:'/pde/access',search:''};
    const document=/** @type {any} */ ({createElement:(/** @type {string} */ tag)=>new Element(tag),
        createTextNode:(/** @type {string} */ text)=>({tag:'#text',textContent:text}),
        defaultView:{location,history:{replaceState:(/** @type {any} */ _state,/** @type {string} */ _title,/** @type {string} */ url)=>{location.hash=new URL(url,'https://desk.test').hash;}},addEventListener:()=>{}}});
    const section=new Element('section');
    let mounts=0;
    const capabilities={readLocalInstallation:async()=>location.hash==='#office=office-1'
        ? {status:'available',scope:'office',attachments:offices,officeOptions:offices}
        : {status:'unavailable',scope:'office',officeOptions:offices},
    mountPolicyEditor:()=>{mounts++;return {refresh:async()=>{},prepareTargetChange:()=>true};}};
    const page=mountPdeAccessPage({document,section:/** @type {any} */ (section),capabilities,resource:{}});
    await page.refresh();
    assert.equal(mounts,0);
    assert.equal(section.findAll('select').length,0);
    assert.equal(mounts,0);
});
