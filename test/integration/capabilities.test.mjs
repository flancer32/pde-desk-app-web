import test from 'node:test';
import assert from 'node:assert/strict';
import {createContainer} from '../Runtime.mjs';
import {createDeskCapabilities} from '../../web/capabilities.mjs';
const deskComponents=await createContainer().get('Pde_Desk_Web_Browser_deskComponents__createDeskComponents$');

/** @param {{embedded?:boolean;attached?:boolean;selectedOffice?:string|null;operations?:any[]}} [options] @returns {any} */
function fixture(options = {}) {
    const {embedded = false, attached = false, selectedOffice = null}=options;
    /** @type {any} */ const calls = {gate:[], removedGates:[], detachedOffices:[], policies:[],defaults:[],policyReads:0, reset:0, settings:null, confirmations:[]};
    const officeId=selectedOffice??'office-id';
    let lifecycle = {status:'available'};
    let confirmation = true;
    const windowObject = /** @type {any} */ ({parent:null, crypto:{subtle:{digest:async() => new Uint8Array(32)}},
        indexedDB:{deleteDatabase:(/** @type {string} */ name) => {calls.resetDatabase=name; const request=/** @type {any} */ ({}); queueMicrotask(() => request.onsuccess()); return request;}},
        location:{pathname:'/pde/installation',replace:(/** @type {string} */ value)=>{calls.locationReplace=value;},
            reload:() => {calls.reload=true;},hash:selectedOffice?`#office=${selectedOffice}`:''}, confirm:(/** @type {string} */ message) => {calls.confirmations.push(message); return confirmation;}});
    windowObject.parent = embedded ? {} : windowObject;
    const desk = {deskId:'desk-id', publicJwk:{kty:'OKP', crv:'Ed25519', x:'public'},
        snapshot:() => ({attachments:attached ? [{office:officeId,desk:'route',label:'Office',relationshipRevision:1,defaultExposition:['call']},
            {office:'other-office',desk:'other',label:'Other',relationshipRevision:2}] : [], gates:[{gate:'gate-id',publicJwk:{kty:'OKP',crv:'Ed25519',x:'gate-public'}}], gateOrigins:[], consumers:[]}),
        trustGate:async (/** @type {any} */ key) => {calls.gate.push(key); return 'gate-id';},
        removeGate:async (/** @type {any} */ gate)=>{calls.removedGates.push(gate);},
        detach:async (/** @type {any} */ office)=>{calls.detachedOffices.push(office);},
        listConsumerPolicies:() => {calls.policyReads++; return [{context:{deskId:'desk-id',gate:'gate-id',account:'account-id',
            consumer:'consumer-id',office:'office-id',desk:'desk'},officeLabel:'Office',
        gateOAuthStatus:'unknown',policy:['call']}];},
        updateConsumerPolicy:async (/** @type {any} */ context,/** @type {any} */ expected,/** @type {any} */ codes) => {calls.policies.push({context,expected,codes});},
        setDefaultExposition:async(/** @type {any} */ office,/** @type {any} */ codes,/** @type {any} */ expected,/** @type {any} */ revision)=>
            calls.defaults.push({office,codes,expected,revision})};
    const policyContext = {deskId:'desk-id',gate:'gate-id',account:'account-id',consumer:'consumer-id',office:'office-id',desk:'desk'};
    const application = {desk:{...desk,readDiagnostics:async()=>({status:'available',scope:'effective-sharedworker-partition',retentionMs:259200000,
        maxRecords:500,records:[]})}, async resetDeskInstallation(/** @type {{onBlocked?:()=>void}} */ options) {
        const {onBlocked}=options;
        calls.closed=true;calls.resetDatabase='pde-desk';onBlocked?.();
    }};
    const capabilities = deskComponents.createCapabilities({getLifecycle:() => lifecycle, getApplication:() => application,
        getAdapters:() => [{operations:options.operations??[{code:'call', definition:{format:'urn:pde:definition:json-schema:1',document:{description:'Call', inputSchema:{type:'object'}}}}]}],
        windowObject});
    return {capabilities,calls,windowObject,policyContext,setConfirmation:(/** @type {boolean} */ value) => {confirmation = value;},
        setLifecycle:(/** @type {any} */ value) => {lifecycle = value;}};
}

test('Resource receives only the bounded infrastructure capability surface', async() => {
    const {capabilities,calls,policyContext,setConfirmation} = fixture();
    assert.deepEqual(Object.keys(capabilities).sort(), ['approveGateKey','getAdminAvailability','removeGateTrust','removeOfficeAttachment',
        'mountDiagnostics','mountPolicyEditor','readLocalDiagnostics','readLocalInstallation','requestOfficeAttachmentApproval','resetDeskInstallation','saveDefaultExposition','saveLocalPolicy'].sort());
    const model = capabilities.readLocalInstallation();
    assert.equal(model.status, 'available');
    assert.equal(model.installation.id, 'desk-id');
    assert.equal('privateKey' in model.installation, false);
    assert.equal(await capabilities.requestOfficeAttachmentApproval({office:'office', desk:'route', origin:'https://office.example',
        publicJwk:{kty:'OKP', crv:'Ed25519', x:'office-public'}, continuity:'new'}), true);
    assert.match(calls.confirmations[0], /Office key: 00:00:00:00:00:00:00:00/);
    assert.deepEqual(await capabilities.approveGateKey({publicJwk:{kty:'OKP', crv:'Ed25519', x:'gate-public'}}),
        {status:'approved', gate:'gate-id'});
    assert.equal(calls.gate.length, 1);
    await assert.rejects(capabilities.approveGateKey({publicJwk:{kty:'OKP', crv:'Ed25519', x:'private', d:'secret'}}),
        /public Ed25519 Gate key/);
    assert.equal(calls.gate.length, 1, 'a private Gate key is rejected before reaching Core');
    assert.match(calls.confirmations.at(-1), /independently verified Gate public key/);
    calls.gate.length = 0;
    calls.confirmations.length = 0;
    setConfirmation(false);
    assert.deepEqual(await capabilities.approveGateKey({publicJwk:{kty:'OKP', crv:'Ed25519', x:'gate-public'}}),
        {status:'cancelled'});
    assert.deepEqual(calls.gate, [], 'cancelled Person confirmation never reaches Core');
    setConfirmation(true);
    assert.deepEqual(await capabilities.removeGateTrust({gate:'gate-id'}),{status:'removed',gate:'gate-id'});
    assert.deepEqual(calls.removedGates,['gate-id']);
    assert.match(calls.confirmations.at(-1),/blocks automatic trust recovery/);
    calls.removedGates.length=0;setConfirmation(false);
    assert.deepEqual(await capabilities.removeGateTrust({gate:'gate-id'}),{status:'cancelled'});
    assert.deepEqual(calls.removedGates,[],'cancelled removal never reaches Desk Core');
    setConfirmation(true);
    assert.deepEqual(await capabilities.saveLocalPolicy({context:policyContext, expectedPolicy:['call'], operationCodes:[], operationNotes:{call:'Resource-specific note.'}}),
        {status:'saved', operationCodes:[]});
    assert.deepEqual(calls.policies, [{context:policyContext, expected:['call'], codes:[]}]);
    const defaults=fixture({attached:true});
    assert.deepEqual(await defaults.capabilities.saveDefaultExposition({office:'office-id',expected:['call'],codes:[],expectedRelationshipRevision:1}),
        {status:'saved',office:'office-id',defaultExposition:[]});
    assert.deepEqual(defaults.calls.defaults,[{office:'office-id',codes:[],expected:['call'],revision:1}]);
    assert.deepEqual(await capabilities.resetDeskInstallation(), {status:'reset'});
    assert.equal(calls.resetDatabase, 'pde-desk');
    assert.equal(calls.closed, true);
    assert.equal(calls.locationReplace, '/pde/installation','reset removes a stale Office selector and returns to Installation');
    assert.equal(calls.reload, undefined);
    assert.match(calls.confirmations.at(-1), /Resource data is not part of this Desk reset/);
    assert.doesNotMatch(calls.confirmations.at(-1), /Telegram/);
});

test('diagnostic capability is standalone-only and turns a failed read into unavailable without affecting Desk state',async()=>{
    const {capabilities,setLifecycle}=fixture();
    assert.equal((await capabilities.readLocalDiagnostics()).status,'available');
    /** @type {any} */ const element=()=>{
        /** @type {any[]} */ const children=[];
        /** @type {(...items:any[])=>void} */ const append=(...items)=>{children.push(...items);};
        /** @type {(...items:any[])=>void} */ const replaceChildren=(...items)=>{children.splice(0,children.length,...items);};
        return {children,setAttribute(){},append,replaceChildren,addEventListener(){}};
    };
    const container=element();
    const mounted=capabilities.mountDiagnostics(/** @type {any} */ ({container,document:{createElement:element}}));
    await mounted.ready;
    const embedded=fixture({embedded:true});
    await assert.rejects(embedded.capabilities.readLocalDiagnostics(),/Open this Desk directly/);
    assert.throws(()=>embedded.capabilities.mountDiagnostics(/** @type {any} */ ({container,document:{}})),/Open this Desk directly/);
    setLifecycle({status:'unavailable'});
    await assert.rejects(capabilities.readLocalDiagnostics(),/Runtime Owner is unavailable/);
});

test('shared editor exposes local Default targets and saves through the Runtime Owner',async()=>{
    const office='11111111-1111-4111-8111-111111111111',/** @type {any[]} */ records=[];
    const officeNames=[
        {gate:'gate-id',account:'account-id',office,officeCode:'Work',source:'office-channel',observedAt:10},
        {gate:'gate-other',account:'account-other',office,officeCode:'Archive',source:'office-channel',observedAt:11},
    ];
    const attachment={office,desk:'echo',label:'Echo',relationshipRevision:7,defaultExposition:['call'],officeMetadata:officeNames};
    const desk={deskId:'desk-id',snapshot:()=>({attachments:[attachment],gateOrigins:[{gate:'gate-id',origin:'https://gate.example'},
        {gate:'gate-other',origin:'https://other.example'}]}),listConsumerPolicies:()=>[
        {context:{deskId:'desk-id',gate:'gate-id',account:'account-id',consumer:'consumer-id',office,desk:'echo'},
            deskLabel:'Echo',officeName:'Work',consumerName:'Person',officeMetadata:officeNames[0],
            consumerMetadata:{name:'Person',source:'gate-account-api',observedAt:12},policy:['call']}],
        /** @param {any} context @param {string[]} expected @param {string[]} codes @param {number} revision */
        updateConsumerPolicy:async(context,expected,codes,revision)=>records.push(['consumer',context,expected,codes,revision]),
        /** @param {string} office @param {string[]} codes @param {string[]} expected @param {number} revision */
        setDefaultExposition:async(office,codes,expected,revision)=>records.push([office,codes,expected,revision])};
    const application={desk};let mounted=null;
    const windowObject=/** @type {any} */ ({location:{hash:`#office=${office}`},confirm:()=>true});windowObject.parent=windowObject;
    const capabilities=createDeskCapabilities({createDashboardReader:()=>()=>({status:'available'}),getAdminAvailability:()=>({}),
        mountPolicyEditorView:(/** @type {any} */ input)=>(mounted=input),mountDeskDiagnostics:()=>({}),
        resolveOfficeContext:(/** @type {any} */ {attachments})=>({status:'available',scope:'office',office,attachment:attachments[0]}),
        getLifecycle:()=>({status:'available'}),getApplication:()=>application,getAdapters:()=>[{operations:[
            {code:'read-op',definition:{format:'urn:pde:definition:json-schema:1',document:{title:'Read',description:'Read only',inputSchema:{type:'object',properties:{query:{type:'string'}}},
                outputSchema:{type:'object',properties:{items:{type:'array'}}},annotations:{readOnlyHint:true}}}},
            {code:'write-op',group:'worker-write',definition:{format:'urn:pde:definition:json-schema:1',document:{title:'Write',description:'Writes',inputSchema:{type:'object'},annotations:{readOnlyHint:false}}}},
            {code:'unknown-op',definition:{format:'urn:pde:definition:json-schema:1',document:{description:'Unclassified',inputSchema:{type:'object'}}}},
        ]}],windowObject});
    capabilities.mountPolicyEditor({container:/** @type {any} */ ({}),document:/** @type {any} */ ({}),includeDefaultPolicy:true,
        operationEffects:{'read-op':'Reads local data without external changes.'},operationLabels:{'read-op':'Presented Read'},
        operationGroups:{'write-op':'Presented Write'}});
    const editorOptions=/** @type {any} */ (mounted),policies=editorOptions.listPolicies();
    assert.deepEqual(editorOptions.operations.map((/** @type {any} */ operation)=>operation.group),['read','Presented Write',undefined]);
    assert.deepEqual(editorOptions.operations.map((/** @type {any} */ operation)=>operation.label),['Presented Read','Write','unknown-op']);
    assert.deepEqual(policies.map((/** @type {any} */ item)=>item.kind),['default','consumer']);
    assert.deepEqual(policies[0],{kind:'default',context:{deskId:'desk-id',office},deskLabel:'Echo',officeName:undefined,officeNames:[
        {...officeNames[0],gateLabel:'https://gate.example'},{...officeNames[1],gateLabel:'https://other.example'}],
        officeDisplayName:'Office 1',
        relationshipRevision:7,policy:['call']});
    assert.equal(policies[1].relationshipRevision,7);
    assert.equal(policies[1].gateLabel,'https://gate.example');
    assert.equal(policies[1].consumerMetadata.source,'gate-account-api');
    assert.equal(policies[1].officeMetadata.officeCode,'Work');
    assert.equal(editorOptions.operations[0].purpose,'Read only');
    assert.deepEqual(editorOptions.operations[0].inputSchema,{type:'object',properties:{query:{type:'string'}}});
    assert.deepEqual(editorOptions.operations[0].outputSchema,{type:'object',properties:{items:{type:'array'}}});
    assert.equal(editorOptions.operations[0].effect,'Reads local data without external changes.');
    assert.deepEqual(await editorOptions.savePolicy({record:policies[0],context:policies[0].context,expected:['call'],codes:[]}),
        {status:'saved',operationCodes:[]});
    assert.deepEqual(records,[[office,[],['call'],7]]);
    await assert.rejects(editorOptions.savePolicy({record:{...policies[0],context:{...policies[0].context,deskId:'another-desk'}},
        context:{...policies[0].context,deskId:'another-desk'},expected:['call'],codes:[]}),/Reviewed Default Policy target changed/);
    assert.equal(records.length,1,'foreign reviewed Desk target never reaches Core');
    await editorOptions.savePolicy({record:policies[1],context:policies[1].context,expected:['call'],codes:[]});
    assert.deepEqual(records[1],['consumer',policies[1].context,['call'],[],7],
        'Consumer save carries the exact reviewed attachment revision into Desk Core');
});

test('Access rejects a legacy flat Worker snapshot instead of mixing it into canonical Resource operations',()=>{
    const {capabilities}=fixture({operations:[{code:'call',description:'Echo text',inputSchema:{type:'object'}}]});
    assert.throws(()=>capabilities.mountPolicyEditor({container:{},document:{}}),/Invalid Resource Operation catalogue/);
});

test('Desk Runtime Owner can revoke a saved Office attachment with explicit confirmation', async() => {
    const officeId='11111111-1111-4111-8111-111111111111';
    const {capabilities,calls,setConfirmation} = fixture({attached:true,selectedOffice:officeId});
    await assert.rejects(capabilities.removeOfficeAttachment({office:'other-office',relationshipRevision:2}),/selected Office context/);
    assert.deepEqual(await capabilities.removeOfficeAttachment({office:officeId,relationshipRevision:1}), {status:'removed',office:officeId,relationshipRevision:1});
    assert.deepEqual(calls.detachedOffices, [officeId]);
    setConfirmation(false);
    assert.deepEqual(await capabilities.removeOfficeAttachment({office:officeId,relationshipRevision:1}), {status:'cancelled'});
    assert.deepEqual(calls.detachedOffices, [officeId]);
});
test('unknown Office fragment fails closed for standalone Gate trust removal and installation reset',async()=>{
    const office='11111111-1111-4111-8111-111111111111';
    const {capabilities,calls,windowObject}=fixture({attached:true,selectedOffice:office});
    windowObject.location.hash='#office=123e4567-e89b-42d3-a456-426614174099';
    await assert.rejects(capabilities.removeGateTrust({gate:'gate-id'}),/selected Office context is unavailable/);
    await assert.rejects(capabilities.resetDeskInstallation(),/selected Office context is unavailable/);
    assert.deepEqual(calls.removedGates,[]);
    assert.equal(calls.closed,undefined);
    assert.equal(calls.resetDatabase,undefined);
});
test('embedded execution does not expose standalone administration', async() => {
    const {capabilities,calls,policyContext} = fixture({embedded:true});
    const availability = capabilities.getAdminAvailability();
    assert.equal(availability.trust.available, false);
    assert.equal(availability.policy.available, false);
    assert.equal('reset' in availability,false);
    await assert.rejects(capabilities.approveGateKey({publicJwk:{}, confirmed:true}), /Open this Desk directly/);
    await assert.rejects(capabilities.removeGateTrust({gate:'gate-id'}), /Open this Desk directly/);
    await assert.rejects(capabilities.saveLocalPolicy({context:policyContext, expectedPolicy:['call'], operationCodes:[]}), /Open this Desk directly/);
    assert.deepEqual(calls.policies,[]);
    await assert.rejects(capabilities.resetDeskInstallation(), /Open this Desk directly/);
});

test('cancelled Desk reset leaves the installation and storage untouched', async() => {
    const {capabilities,calls,setConfirmation} = fixture();
    setConfirmation(false);
    assert.deepEqual(await capabilities.resetDeskInstallation(), {status:'cancelled'});
    assert.equal(calls.closed, undefined);
    assert.equal(calls.resetDatabase, undefined);
    assert.equal(calls.reload, undefined);
});

test('a non-owner view cannot read or update the Runtime Owner Policy state', async() => {
    const {capabilities,calls,setLifecycle} = fixture({embedded:true});
    setLifecycle({status:'another-runtime-owner'});
    assert.throws(() => capabilities.mountPolicyEditor({container:{}, document:{}, operationNotes:{}}), /Runtime Owner is unavailable/);
    await assert.rejects(capabilities.saveLocalPolicy({context:{}, expectedPolicy:[], operationCodes:[]}), /Runtime Owner is unavailable/);
    assert.equal(calls.policyReads, 0);
    assert.equal(calls.policies.length, 0);
});
