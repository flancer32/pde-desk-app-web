import test from 'node:test';
import assert from 'node:assert/strict';
import {createContainer} from '../Runtime.mjs';
const container=createContainer();
const createDashboardReader = await container.get('Pde_Desk_Web_Browser_dashboard__createDashboardReader');
const resolveOfficeContext = await container.get('Pde_Desk_Web_Browser_officeContext__resolveOfficeContext');

const officeA='123e4567-e89b-42d3-a456-426614174000';
const officeB='123e4567-e89b-42d3-a456-426614174001';
/** @param {string} search */
const reader=search=>createDashboardReader({resolveOfficeContext,getLifecycle:()=>({status:'available'}),search:()=>search,now:()=> 'now',
    getApplication:()=>({desk:{deskId:'333e4567-e89b-42d3-a456-426614174000',publicJwk:{kty:'OKP',crv:'Ed25519',x:'desk-key'},snapshot:()=>({
        attachments:[{office:officeA,desk:'echo',label:'Echo',origin:'https://echo.example',officePublicJwk:{kty:'OKP',crv:'Ed25519',x:'a'}},
            {office:officeB,desk:'telegram',label:'Telegram',origin:'https://telegram.example',officePublicJwk:{kty:'OKP',crv:'Ed25519',x:'b'}}],
        gates:[],gateOrigins:[],consumers:[
            {office:officeA,removed:false,policy:['read']},
            {office:officeB,removed:false,policy:['send']},
        ],
    })}}),getAdapters:()=>[]});

test('Office URL selection filters only the local relationship and Policy projection',()=>{
    const snapshot=reader(`?office=${officeB}`)();
    assert.equal(snapshot.status,'available');
    assert.equal(snapshot.scope,'office');
    assert.equal(snapshot.office,officeB);
    assert.deepEqual((/** @type {any[]} */ (snapshot.attachments)).map(item=>item.office),[officeB]);
    assert.deepEqual(snapshot.policies,{activeEntries:1,removedEntries:0,configuredOperationAssignments:1});
});

test('unknown, malformed and duplicate Office selectors expose no unscoped relationships',()=>{
    for (const search of ['?office=123e4567-e89b-42d3-a456-426614174099','?office=bad',`?office=${officeA}&office=${officeB}`]) {
        const snapshot=reader(search)();
        assert.equal(snapshot.status,'unavailable');
        assert.deepEqual(snapshot.attachments,undefined);
    }
});

