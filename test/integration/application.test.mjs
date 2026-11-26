import test from 'node:test';
import assert from 'node:assert/strict';
import {createContainer,createWire} from '../Runtime.mjs';
import {createDeskApplication} from '../../web/Application.mjs';

/** @param {any} wire @param {any} deskIdentity */
async function historicalState(wire,deskIdentity) {
    const [gate,office]=await Promise.all([wire.createIdentity(),wire.createIdentity()]);
    const account=crypto.randomUUID(),officeId=crypto.randomUUID();
    return {version:3,deskId:deskIdentity.deskId,attachmentRevision:1,
        attachments:[{office:officeId,desk:'echo',label:'Echo',officePublicJwk:office.publicJwk,
            relationshipRevision:1,defaultExposition:['call']}],
        gates:[{gate:gate.id,publicJwk:gate.publicJwk}],gateOrigins:[{gate:gate.id,origin:'https://garage.gate.pde.network'}],
        accesses:[{gate:gate.id,account,consumerAccess:'legacy-access-marker',office:officeId,desk:'echo',
            attempt:crypto.randomUUID(),removed:false,policy:[]}]};
}

function ownerLock() {
    return {request(/** @type {string} */ name,/** @type {{ifAvailable?:boolean;mode?:string}} */ options,
        /** @type {(lock:any)=>any} */ callback) {
        assert.equal(name,'pde-desk-v3:installation');assert.equal(options.ifAvailable,true);
        return callback({name});
    }};
}

const echoAdapter={operations:[{code:'call',definition:{format:'urn:pde:definition:json-schema:1',
    document:{description:'Call',inputSchema:{type:'object'}}},execute:async()=>({})}]};

test('DI resolves browser application composition and creates a Desk Core runtime', async()=>{
    const container = createContainer();
    container.enableTestMode();
    const wire=createWire({crypto:globalThis.crypto}), identity={...await wire.createIdentity(),deskId:crypto.randomUUID()};
    let attachedDesk;
    container.register('Pde_Desk_Web_Browser_storage__openInstallation', async()=>({identity, state:null, save:async()=>{}, close(){}}));
    container.register('Pde_Desk_Web_Browser_attachment__installOfficeBridge', /** @param {{desk:any}} input */ ({desk})=>{
        attachedDesk = desk;
        return {announceAvailability(){}, close(){}};
    });

    const application = await container.get('Pde_Desk_Web_Application$');
    const lockManager={request(/** @type {string} */ name,/** @type {{ifAvailable?:boolean;mode?:string}} */ options,
        /** @type {(lock:any)=>any} */ callback){assert.equal(name,'pde-desk-v3:installation');assert.equal(options.ifAvailable,true);return callback({name});}};
    const runtime = await application.start({adapters:[], windowObject:{navigator:{locks:lockManager}}, cryptoObject:globalThis.crypto});
    assert.equal(runtime.desk, attachedDesk);
    assert.equal(typeof runtime.desk.receive, 'function');
    assert.equal(typeof runtime.announceAvailability, 'function');
    runtime.close();
});

test('Desk startup migrates v3 infrastructure and drops legacy OAuth Policy before Core startup',async()=>{
    const container=createContainer();container.enableTestMode();
    const wire=createWire({crypto:globalThis.crypto}),identity={...await wire.createIdentity(),deskId:crypto.randomUUID()};
    const legacy=await historicalState(wire,identity);
    /** @type {any} */ let savedState;
    let bridgeStarted=false;
    const installation={identity,state:legacy,async save(/** @type {any} */ state){savedState=structuredClone(state);},close(){}};
    const application=createDeskApplication({openInstallation:async()=>installation,installOfficeBridge:()=>{
        bridgeStarted=true;return {announceAvailability(){},close(){}};
    }});
    const createDesk=await container.get('Pde_Desk_Core_Desk__createDesk');
    const runtime=await application({wire,createDesk,adapters:[echoAdapter],defaultExposition:['call'],storage:installation,
        windowObject:{navigator:{locks:ownerLock()}},lockManager:ownerLock()});
    const migrated=runtime.desk.snapshot();
    assert.equal(migrated.version,4);
    assert.equal(migrated.deskId,identity.deskId);
    assert.deepEqual(migrated.attachments,legacy.attachments);
    assert.deepEqual(migrated.gates,legacy.gates);
    assert.deepEqual(migrated.gateOrigins,legacy.gateOrigins);
    assert.deepEqual(migrated.consumers,[]);
    assert.equal(Object.hasOwn(migrated,'accesses'),false);
    assert.deepEqual(savedState,migrated);
    assert.equal(bridgeStarted,true);
    runtime.close();
});

test('Desk migration save failure leaves legacy state and does not install Office bridge',async()=>{
    const container=createContainer();container.enableTestMode();
    const wire=createWire({crypto:globalThis.crypto}),identity={...await wire.createIdentity(),deskId:crypto.randomUUID()};
    const legacy=await historicalState(wire,identity),failure=Error('Injected Desk state commit failure');
    let bridgeStarted=false,closed=false;
    const installation={identity,state:legacy,async save(){throw failure;},close(){closed=true;}};
    const application=createDeskApplication({openInstallation:async()=>installation,installOfficeBridge:()=>{
        bridgeStarted=true;return {announceAvailability(){},close(){}};
    }});
    const createDesk=await container.get('Pde_Desk_Core_Desk__createDesk');
    await assert.rejects(application({wire,createDesk,adapters:[echoAdapter],defaultExposition:['call'],storage:installation,
        windowObject:{navigator:{locks:ownerLock()}},lockManager:ownerLock()}),error=>error===failure);
    assert.deepEqual(installation.state,legacy);
    assert.equal(bridgeStarted,false);
    assert.equal(closed,true);
});

test('Desk v3 Access without a Gate origin is rejected before mutation',async()=>{
    const container=createContainer();container.enableTestMode();
    const wire=createWire({crypto:globalThis.crypto}),identity={...await wire.createIdentity(),deskId:crypto.randomUUID()};
    const legacy=await historicalState(wire,identity);legacy.gateOrigins=[];
    let saveCalls=0,bridgeStarted=false,closed=false;
    const installation={identity,state:legacy,async save(){saveCalls++;},close(){closed=true;}};
    const application=createDeskApplication({openInstallation:async()=>installation,installOfficeBridge:()=>{
        bridgeStarted=true;return {announceAvailability(){},close(){}};
    }});
    const createDesk=await container.get('Pde_Desk_Core_Desk__createDesk');
    await assert.rejects(application({wire,createDesk,adapters:[echoAdapter],defaultExposition:['call'],storage:installation,
        windowObject:{navigator:{locks:ownerLock()}},lockManager:ownerLock()}),/Cannot identify legacy Desk Access scope/);
    assert.deepEqual(installation.state,legacy);
    assert.equal(saveCalls,0);
    assert.equal(bridgeStarted,false);
    assert.equal(closed,true);
});

test('shared Desk v3 with another Gate Access is rejected without dropping unrelated state',async()=>{
    const container=createContainer();container.enableTestMode();
    const wire=createWire({crypto:globalThis.crypto}),identity={...await wire.createIdentity(),deskId:crypto.randomUUID()};
    const legacy=await historicalState(wire,identity),star=await wire.createIdentity();
    legacy.gates.push({gate:star.id,publicJwk:star.publicJwk});
    legacy.gateOrigins.push({gate:star.id,origin:'https://star.gate.pde.network'});
    legacy.accesses.push({...legacy.accesses[0],gate:star.id,consumerAccess:'star-access-marker'});
    let saveCalls=0,bridgeStarted=false,closed=false;
    const installation={identity,state:legacy,async save(){saveCalls++;},close(){closed=true;}};
    const application=createDeskApplication({openInstallation:async()=>installation,installOfficeBridge:()=>{
        bridgeStarted=true;return {announceAvailability(){},close(){}};
    }});
    const createDesk=await container.get('Pde_Desk_Core_Desk__createDesk');
    await assert.rejects(application({wire,createDesk,adapters:[echoAdapter],defaultExposition:['call'],storage:installation,
        windowObject:{navigator:{locks:ownerLock()}},lockManager:ownerLock()}),/Desk state contains Access outside Garage scope/);
    assert.deepEqual(installation.state,legacy);
    assert.equal(saveCalls,0);
    assert.equal(bridgeStarted,false);
    assert.equal(closed,true);
});

test('Desk refuses to open IndexedDB when exclusive installation ownership is unavailable',async()=>{
    const container=createContainer();container.enableTestMode();
    let storageOpened=false;
    container.register('Pde_Desk_Web_Browser_storage__openInstallation',async()=>{storageOpened=true;});
    const application=await container.get('Pde_Desk_Web_Application$');
    await assert.rejects(application.start({windowObject:{navigator:{locks:null}}}),/ownership unavailable/);
    assert.equal(storageOpened,false);
});

test('Desk classifies a held installation lock before opening storage or Core',async()=>{
    const container=createContainer();container.enableTestMode();
    let storageOpened=false, coreCreated=false;
    container.register('Pde_Desk_Web_Browser_storage__openInstallation',async()=>{storageOpened=true;});
    container.register('Pde_Desk_Core_Desk__createDesk',()=>{coreCreated=true;return {};});
    const application=await container.get('Pde_Desk_Web_Application$');
    const lockManager={request(/** @type {string} */ name, /** @type {any} */ options, /** @type {(lock:any)=>any} */ callback){
        assert.equal(name,'pde-desk-v3:installation');assert.equal(options.ifAvailable,true);
        return callback(null);
    }};
    await assert.rejects(application.start({windowObject:{navigator:{locks:lockManager}}}),error=>{
        assert.equal((/** @type {Error & {code?:string}} */ (error)).code,'DESK_ALREADY_RUNNING');
        return true;
    });
    assert.equal(storageOpened,false);
    assert.equal(coreCreated,false);
});

test('unrelated installation lock failures are not classified as duplicate owners',async()=>{
    const container=createContainer();container.enableTestMode();
    container.register('Pde_Desk_Web_Browser_storage__openInstallation',async()=>{});
    const application=await container.get('Pde_Desk_Web_Application$');
    const failure=Error('Web Locks request failed');
    const lockManager={request(){return Promise.reject(failure);}};
    await assert.rejects(application.start({windowObject:{navigator:{locks:lockManager}}}),error=>{
        assert.equal(error,failure);
        assert.notEqual((/** @type {Error & {code?:string}} */ (error)).code,'DESK_ALREADY_RUNNING');
        return true;
    });
});
