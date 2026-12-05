import test from 'node:test';
import assert from 'node:assert/strict';
import {deleteInstallation,openInstallation} from '../../web/storage.mjs';
import {createWire} from '../Runtime.mjs';

function indexedDbWithPersistentRecord() {
    /** @type {any} */ let record;
    let failNextWrite=false;
    const database = {
        createObjectStore() {},
        close() {},
        transaction() {
            let pendingRecord=record;
            let writeRequested=false;
            let aborted=false;
            let finished=false;
            const finish=()=>{
                if(finished)return;
                finished=true;
                if(aborted) {transaction.onabort?.();return;}
                if(writeRequested&&failNextWrite) {failNextWrite=false;transaction.onabort?.();return;}
                if(writeRequested) record=pendingRecord;
                transaction.oncomplete?.();
            };
            const transaction = /** @type {any} */ ({
                objectStore() {
                    return {
                        get() {
                            const request = /** @type {any} */ ({});
                            queueMicrotask(() => {
                                request.result = record;
                                request.onsuccess?.();
                                queueMicrotask(finish);
                            });
                            return request;
                        },
                        add(/** @type {any} */ value) {pendingRecord=value;writeRequested=true;queueMicrotask(finish);},
                        put(/** @type {any} */ value) {pendingRecord=value;writeRequested=true;queueMicrotask(finish);},
                    };
                },
                abort() {aborted=true;queueMicrotask(finish);},
            });
            return transaction;
        },
    };
    const indexedDB={open() {
        const request = /** @type {any} */ ({result:database});
        queueMicrotask(() => {
            if (record === undefined) request.onupgradeneeded?.();
            request.onsuccess?.();
        });
        return request;
    }};
    return {indexedDB,seed(/** @type {any} */ value) {record=value;},failNextWrite() {failNextWrite=true;}};
}

test('new installations are marked complete and ordinary relaunch preserves v5 history', async() => {
    const wire = createWire({crypto:globalThis.crypto});
    const storage = indexedDbWithPersistentRecord();
    const cryptoObject = {randomUUID:()=> '11111111-1111-4111-8111-111111111111', subtle:globalThis.crypto.subtle};
    const first = await openInstallation({wire,indexedDB:storage.indexedDB,cryptoObject});
    const identity = first.identity;
    assert.equal(first.historyMode,'complete');
    const state = {version:5,deskId:identity.deskId,historyMode:'complete',attachmentHistory:[],gateHistory:[],attachments:[],gates:[],gateOrigins:[],consumers:[]};
    await first.save(state);
    first.close();
    const relaunched = await openInstallation({wire,indexedDB:storage.indexedDB,cryptoObject});
    assert.equal(relaunched.identity.deskId,identity.deskId);
    assert.equal(relaunched.identity.id,identity.id);
    assert.deepEqual(relaunched.state,state);
    relaunched.close();
});

test('an existing state-null IndexedDB installation remains legacy-unknown across first save and relaunch', async() => {
    const wire=createWire({crypto:globalThis.crypto}),storage=indexedDbWithPersistentRecord();
    const identity={...await wire.createIdentity(),deskId:'22222222-2222-4222-8222-222222222222'};
    storage.seed({identity,state:null});
    const opened=await openInstallation({wire,indexedDB:storage.indexedDB});
    assert.equal(opened.historyMode,'legacy-unknown');
    const state={version:5,deskId:identity.deskId,historyMode:'legacy-unknown',attachmentHistory:[],gateHistory:[],attachments:[],gates:[],gateOrigins:[],consumers:[]};
    await opened.save(state);opened.close();
    const reopened=await openInstallation({wire,indexedDB:storage.indexedDB});
    assert.equal(reopened.historyMode,'legacy-unknown');
    assert.deepEqual(reopened.state,state);reopened.close();
});

test('failed installation state write leaves the last committed state intact', async() => {
    const wire=createWire({crypto:globalThis.crypto});
    const storage=indexedDbWithPersistentRecord();
    const initial=await openInstallation({wire,indexedDB:storage.indexedDB});
    const identity=initial.identity;
    const committed={version:5,deskId:identity.deskId,historyMode:'complete',attachmentHistory:[],gateHistory:[],attachments:[],gates:[],gateOrigins:[],consumers:[]};
    const candidate={...committed,attachmentRevision:1};
    await initial.save(committed);
    storage.failNextWrite();
    await assert.rejects(initial.save(candidate),/Desk state commit failed/);
    initial.close();

    const reopened=await openInstallation({wire,indexedDB:storage.indexedDB});
    assert.equal(reopened.identity.deskId,identity.deskId);
    assert.equal(reopened.identity.id,identity.id);
    assert.deepEqual(reopened.state,committed);
    reopened.close();
});

test('clean installation deletes only the PDE database and waits for blocked connections', async() => {
    /** @type {any[]} */ const deleted=[];
    const indexedDB={deleteDatabase(/** @type {string} */ name) {
        deleted.push(name);
        const request=/** @type {any} */ ({});
        queueMicrotask(() => {request.onblocked?.(); request.onsuccess?.();});
        return request;
    }};
    let blockedCount=0;
    const blocked=()=>{blockedCount++;};
    await deleteInstallation({indexedDB:/** @type {any} */ (indexedDB), onBlocked:blocked});
    assert.deepEqual(deleted,['pde-desk','pde-desk-v3']);
    assert.equal(blockedCount,2);
});
