import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfficeContextReloadGuard,resolveOfficeContext} from '../../web/officeContext.mjs';

const officeA='123e4567-e89b-42d3-a456-426614174000';
const officeB='123e4567-e89b-42d3-a456-426614174001';
const attachments=[
    {office:officeA,desk:'echo',label:'Echo',origin:'https://echo.example'},
    {office:officeB,desk:'telegram',label:'Telegram',origin:'https://telegram.example'},
];

test('no Office selector keeps the ordinary standalone Desk context',()=>{
    assert.deepEqual(resolveOfficeContext({hash:'',attachments}),{status:'available',scope:'standalone',office:null,attachment:null});
});

test('a canonical Office selector chooses only the matching locally saved relationship',()=>{
    assert.deepEqual(resolveOfficeContext({hash:`#office=${officeB}`,attachments}),{
        status:'available',scope:'office',office:officeB,attachment:attachments[1],
    });
});

test('unknown Office selection remains unavailable and cannot fall back to standalone',()=>{
    assert.deepEqual(resolveOfficeContext({hash:'#office=123e4567-e89b-42d3-a456-426614174099',attachments}),{
        status:'unavailable',scope:'office',office:'123e4567-e89b-42d3-a456-426614174099',attachment:null,
    });
});

test('duplicate and malformed Office fragments are rejected explicitly',()=>{
    for (const hash of [`#office=${officeA}&office=${officeB}`,'#office=not-a-uuid','#office='])
        assert.deepEqual(resolveOfficeContext({hash,attachments}),{status:'invalid',scope:'office',office:null,attachment:null});
});

test('the URL selector never creates a local attachment or authority record',()=>{
    /** @type {any[]} */ const empty=[];
    const result=resolveOfficeContext({hash:`#office=${officeA}`,attachments:empty});
    assert.equal(result.status,'unavailable');
    assert.deepEqual(empty,[]);
});

test('query parameters do not select an Office context',()=>{
    assert.deepEqual(resolveOfficeContext({hash:'',attachments}),{status:'available',scope:'standalone',office:null,attachment:null});
});

test('Office fragment changes reload even when the initial selector is unavailable',()=>{
    const listeners=new Map();let reloads=0;
    const windowObject={location:{hash:'#office=123e4567-e89b-42d3-a456-426614174099',reload(){reloads++;}},
        addEventListener:(/** @type {string} */ name,/** @type {Function} */ listener)=>listeners.set(name,listener),
        removeEventListener:(/** @type {string} */ name)=>listeners.delete(name)};
    const guard=createOfficeContextReloadGuard(/** @type {any} */ (windowObject));
    windowObject.location.hash='';
    listeners.get('hashchange')?.({});
    listeners.get('popstate')?.({});
    assert.equal(reloads,1);
    guard.close();
    assert.equal(listeners.size,0);
});

test('Office fragment changes preserve unsaved Access edits when the Person cancels',()=>{
    const listeners=new Map();let reloads=0;let restored='';
    const location={hash:'#office='+officeA,pathname:'/pde/access',search:'',reload(){reloads++;}};
    const windowObject={location,history:{replaceState:(/** @type {any} */ _state,/** @type {string} */ _title,/** @type {string} */ url)=>{restored=url;location.hash=url.split('#')[1]?`#${url.split('#')[1]}`:'';}},
        addEventListener:(/** @type {string} */ name,/** @type {Function} */ listener)=>listeners.set(name,listener),
        removeEventListener:(/** @type {string} */ name)=>listeners.delete(name)};
    const guard=createOfficeContextReloadGuard(/** @type {any} */ (windowObject),()=>false);
    location.hash='';listeners.get('hashchange')?.({});
    assert.equal(restored,`/pde/access#office=${officeA}`);
    assert.equal(location.hash,`#office=${officeA}`);
    assert.equal(reloads,0);
    guard.close();
});

test('accepted Access selector changes establish the new Office baseline for a later cancelled hash change',()=>{
    const listeners=new Map();let reloads=0;let restored='';
    const location={hash:'#office='+officeA,pathname:'/pde/access',search:'',reload(){reloads++;}};
    const windowObject={location,history:{replaceState:(/** @type {any} */ _state,/** @type {string} */ _title,/** @type {string} */ url)=>{restored=url;location.hash=url.split('#')[1]?`#${url.split('#')[1]}`:'';}},
        addEventListener:(/** @type {string} */ name,/** @type {Function} */ listener)=>listeners.set(name,listener),
        removeEventListener:(/** @type {string} */ name)=>listeners.delete(name)};
    const guard=createOfficeContextReloadGuard(/** @type {any} */ (windowObject),()=>false);
    location.hash=`#office=${officeB}`;
    guard.setSelectedHash(location.hash);
    location.hash=`#office=${officeA}`;listeners.get('hashchange')?.({});
    assert.equal(restored,`/pde/access#office=${officeB}`);
    assert.equal(location.hash,`#office=${officeB}`);
    assert.equal(reloads,0);
    guard.close();
});

