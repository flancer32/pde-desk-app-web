import test from 'node:test';
import assert from 'node:assert/strict';
import {createContainer} from '../Runtime.mjs';
const container=createContainer();
const createDashboardReader = await container.get('Pde_Desk_Web_Browser_dashboard__createDashboardReader');
const resolveOfficeContext = await container.get('Pde_Desk_Web_Browser_officeContext__resolveOfficeContext');

const officeA='123e4567-e89b-42d3-a456-426614174000';
const officeB='123e4567-e89b-42d3-a456-426614174001';
/** @param {string} hash */
const reader=hash=>createDashboardReader({resolveOfficeContext,getLifecycle:()=>({status:'available'}),hash:()=>hash,now:()=> 'now',
    getApplication:()=>({desk:{deskId:'333e4567-e89b-42d3-a456-426614174000',publicJwk:{kty:'OKP',crv:'Ed25519',x:'desk-key'},snapshot:()=>({
        attachments:[{office:officeA,desk:'echo',label:'Echo',origin:'https://echo.example',officePublicJwk:{kty:'OKP',crv:'Ed25519',x:'a'}},
            {office:officeB,desk:'telegram',label:'Telegram',origin:'https://telegram.example',officePublicJwk:{kty:'OKP',crv:'Ed25519',x:'b'}}],
        gates:[],gateOrigins:[],consumers:[
            {office:officeA,removed:false,policy:['read']},
            {office:officeB,removed:false,policy:['send']},
        ],
    })}}),getAdapters:()=>[]});

test('Office URL selection filters only the local relationship and Policy projection',()=>{
    const snapshot=reader(`#office=${officeB}`)();
    assert.equal(snapshot.status,'available');
    assert.equal(snapshot.scope,'office');
    assert.equal(snapshot.office,officeB);
    assert.deepEqual((/** @type {any[]} */ (snapshot.attachments)).map(item=>item.office),[officeB]);
    assert.deepEqual(snapshot.policies,{activeEntries:1,removedEntries:0,configuredOperationAssignments:1});
});

test('unknown, malformed and duplicate Office selectors expose no unscoped relationships',()=>{
    for (const hash of ['#office=123e4567-e89b-42d3-a456-426614174099','#office=bad',`#office=${officeA}&office=${officeB}`]) {
        const snapshot=reader(hash)();
        assert.equal(snapshot.status,'unavailable');
        assert.deepEqual(snapshot.attachments,undefined);
        assert.equal(snapshot.officeOptions.length,2,'recovery choices remain available without exposing scoped policies');
    }
});

test('Office options preserve exact metadata candidates and do not infer names from the Desk label',()=>{
    const snapshot=createDashboardReader({resolveOfficeContext,getLifecycle:()=>({status:'available'}),hash:()=>`#office=${officeA}`,
        getApplication:()=>({desk:{deskId:'desk',publicJwk:null,snapshot:()=>({attachments:[{office:officeA,desk:'echo',label:'Echo',relationshipRevision:1,
            officeMetadata:[{gate:'g1',account:'a1',office:'o',officeCode:'Work',source:'office-channel',observedAt:2},
                {gate:'g2',account:'a2',office:'o',officeCode:'Work',source:'office-channel',observedAt:3}]},
            {office:officeB,desk:'telegram',label:'Telegram',relationshipRevision:2}],gates:[],gateOrigins:[],consumers:[]})}}),getAdapters:()=>[]})();
    assert.deepEqual(snapshot.officeOptions[0].officeNames,[
        {gate:'g1',account:'a1',officeName:'Work',source:'office-channel',observedAt:2},
        {gate:'g2',account:'a2',officeName:'Work',source:'office-channel',observedAt:3},
    ]);
    assert.equal(snapshot.officeOptions[0].officeName,'Work');
    assert.equal(snapshot.officeOptions[0].deskLabel,'Echo');
    assert.equal(snapshot.officeOptions[1].officeName,undefined);
});

test('canonical nested Operation definitions project into the local Overview',()=>{
    const operation={code:'echo.read',definition:{format:'urn:pde:definition:json-schema:1',document:{title:'Read data',description:'Read data',inputSchema:{type:'object'},outputSchema:null}},
        description:'Read data',inputSchema:{type:'object'},outputSchema:null};
    const snapshot=createDashboardReader({resolveOfficeContext,getLifecycle:()=>({status:'available'}),hash:()=>'',now:()=> 'now',
        getApplication:()=>({desk:{deskId:'desk',publicJwk:null,snapshot:()=>({attachments:[{office:officeA,desk:'echo',label:'Echo'}],
            gates:[],gateOrigins:[],consumers:[{office:officeA,removed:false,policy:['echo.read'],consumerMetadata:{name:'Mira',source:'office-channel',observedAt:7}}]})}}),
        getAdapters:()=>[{operations:[operation]}]})();
    assert.equal(snapshot.status,'available');
    assert.equal(snapshot.scope,'standalone');
    assert.equal(snapshot.deskAttachments.length,1);
    assert.equal(snapshot.deskPolicies.activeEntries,1);
    assert.deepEqual(snapshot.deskConsumers,[{office:officeA,name:'Mira',policyCount:1}]);
    assert.deepEqual(snapshot.consumers,[{office:officeA,name:'Mira',policyCount:1}]);
    assert.deepEqual(snapshot.operations,[{code:'echo.read',description:'Read data',inputSchema:{type:'object'},outputSchema:null}]);
});

test('normalized flat Operation records reproduce and fix the deployed missing-definition stack',()=>{
    const snapshot=createDashboardReader({resolveOfficeContext,getLifecycle:()=>({status:'available'}),hash:()=>'',now:()=> 'now',
        getApplication:()=>({desk:{deskId:'desk',publicJwk:null,snapshot:()=>({attachments:[{office:officeA,desk:'echo',label:'Echo'}],
            gates:[],gateOrigins:[],consumers:[]})}}),
        getAdapters:()=>[{operations:[{code:'call',description:'Echo text',inputSchema:{type:'object'},outputSchema:null}]}]})();
    assert.equal(snapshot.status,'available');
    assert.deepEqual(snapshot.operations,[{code:'call',description:'Echo text',inputSchema:{type:'object'},outputSchema:null}]);
});

test('malformed Operation catalogue records are rejected without mixing nested and flat fields',()=>{
    /** @param {any[]} operations */
    const read=operations=>createDashboardReader({resolveOfficeContext,getLifecycle:()=>({status:'available'}),hash:()=>'',now:()=> 'now',
        getApplication:()=>({desk:{deskId:'desk',publicJwk:null,snapshot:()=>({attachments:[{office:officeA,desk:'echo',label:'Echo'}],
            gates:[],gateOrigins:[],consumers:[]})}}),getAdapters:()=>[{operations}]})();
    for (const operation of [
        {code:'call'},
        {code:'call',description:'Valid flat description',inputSchema:{type:'object'},definition:{format:'urn:pde:definition:json-schema:1'}},
        {code:'call',description:'Valid flat description',inputSchema:{type:'object'},
            definition:{format:'urn:pde:definition:json-schema:1',document:{description:undefined,inputSchema:{type:'object'}}}},
    ]) {
        const snapshot=read([operation]);
        assert.equal(snapshot.status,'unavailable');
        assert.equal(snapshot.failure,'invalid-operation-catalogue');
        assert.equal(snapshot.operations,undefined);
    }
});

test('projection failures preserve independently readable Office choices and never become empty state',()=>{
    const snapshot=createDashboardReader({resolveOfficeContext,getLifecycle:()=>({status:'available'}),hash:()=>'',now:()=> 'now',
        getApplication:()=>({desk:{deskId:'desk',publicJwk:null,snapshot:()=>({attachments:[{office:officeA,desk:'echo',label:'Echo'}],
            gates:[],gateOrigins:[],consumers:[]})}}),
        getAdapters:()=>{throw Error('projection failure');}})();
    assert.equal(snapshot.status,'unavailable');
    assert.equal(snapshot.failure,'local-data-projection');
    assert.equal(snapshot.attachments,undefined);
    assert.equal(snapshot.officeOptions[0].office,officeA);
});

