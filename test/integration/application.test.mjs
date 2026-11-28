import test from 'node:test';
import assert from 'node:assert/strict';
import {createContainer,createWire} from '../Runtime.mjs';
import {createDeskApplication} from '../../web/Application.mjs';

function ownerLock() {
    return {request(/** @type {string} */ name,/** @type {{ifAvailable?:boolean;mode?:string}} */ options,
        /** @type {(lock:any)=>any} */ callback) {
        assert.equal(name,'pde-desk:installation');assert.equal(options.ifAvailable,true);
        return callback({name});
    }};
}

const echoAdapter={operations:[{code:'call',definition:{format:'urn:pde:definition:json-schema:1',
    document:{description:'Call',inputSchema:{type:'object'}}},execute:async()=>({})}]};

test('DI resolves browser application composition and creates a Desk Core runtime', async()=>{
    const container = createContainer();
    container.enableTestMode();
    const wire=createWire({crypto:globalThis.crypto}), identity={...await wire.createIdentity(),deskId:crypto.randomUUID()};
    let attachedDesk,storageCloses=0,bridgeCloses=0;
    container.register('Pde_Desk_Web_Browser_storage__openInstallation', async()=>({identity, state:null, save:async()=>{}, close(){storageCloses++;}}));
    container.register('Pde_Desk_Web_Browser_attachment__installOfficeBridge', /** @param {{desk:any}} input */ ({desk})=>{
        attachedDesk = desk;
        return {announceAvailability(){}, close(){bridgeCloses++;}};
    });

    const application = await container.get('Pde_Desk_Web_Application$');
    const lockManager={request(/** @type {string} */ name,/** @type {{ifAvailable?:boolean;mode?:string}} */ options,
        /** @type {(lock:any)=>any} */ callback){assert.equal(name,'pde-desk:installation');assert.equal(options.ifAvailable,true);return callback({name});}};
    const runtime = await application.start({adapters:[], windowObject:{navigator:{locks:lockManager}}, cryptoObject:globalThis.crypto});
    assert.equal(runtime.desk, attachedDesk);
    assert.equal(runtime.desk.snapshot().version,4);
    assert.equal(typeof runtime.desk.receive, 'function');
    assert.equal(typeof runtime.announceAvailability, 'function');
    runtime.close();runtime.close();
    assert.equal(storageCloses,1);
    assert.equal(bridgeCloses,1);
});

test('clean installation holds the Web Lock through successful database deletion',async()=>{
    const wire=createWire({crypto:globalThis.crypto}),identity={...await wire.createIdentity(),deskId:crypto.randomUUID()};
    let lockReleased=false,deletionHeldLock=false;
    const lockManager={request(_name,_options,callback){return Promise.resolve(callback({})).then(()=>{lockReleased=true;});}};
    const application=createDeskApplication({openInstallation:async()=>({identity,state:null,save:async()=>{},close(){}}),
        deleteInstallation:async()=>{deletionHeldLock=!lockReleased;},installOfficeBridge:()=>({close(){},announceAvailability(){}})});
    const runtime=await application({wire,createDesk:()=>()=>({deskId:identity.deskId}),adapters:[],lockManager,
        windowObject:{navigator:{locks:lockManager}}});
    await runtime.resetDeskInstallation();
    assert.equal(deletionHeldLock,true);
    assert.equal(lockReleased,true);
});

test('Desk startup refuses historical v3 state without changing or removing it',async()=>{
    const container=createContainer();container.enableTestMode();
    const wire=createWire({crypto:globalThis.crypto}),identity={...await wire.createIdentity(),deskId:crypto.randomUUID()};
    const legacy={version:3,deskId:identity.deskId,attachments:[],gates:[],gateOrigins:[],accesses:[]};
    let saveCalls=0,bridgeStarted=false,closed=false;
    const installation={identity,state:legacy,async save(){saveCalls++;},close(){closed=true;}};
    const application=createDeskApplication({openInstallation:async()=>installation,installOfficeBridge:()=>{
        bridgeStarted=true;return {announceAvailability(){},close(){}};
    }});
    const createDesk=await container.get('Pde_Desk_Core_Desk__createDesk');
    await assert.rejects(application({wire,createDesk,adapters:[echoAdapter],defaultExposition:['call'],storage:installation,
        windowObject:{navigator:{locks:{request(/** @type {string} */ _name,/** @type {any} */ _options,
            /** @type {(lock:any)=>any} */ callback){return callback({});}}}},
        lockManager:{request(/** @type {string} */ _name,/** @type {any} */ _options,
            /** @type {(lock:any)=>any} */ callback){return callback({});}}}),/Invalid Desk state/);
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
        assert.equal(name,'pde-desk:installation');assert.equal(options.ifAvailable,true);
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
