import test from 'node:test';
import assert from 'node:assert/strict';
import {deleteInstallation,openInstallation} from '../../web/storage.mjs';
import {createWire} from '../Runtime.mjs';

function indexedDbWithPersistentRecord() {
    let record;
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
            const transaction = {
                objectStore() {
                    return {
                        get() {
                            const request = {};
                            queueMicrotask(() => {
                                request.result = record;
                                request.onsuccess?.();
                                queueMicrotask(finish);
                            });
                            return request;
                        },
                        add(value) {pendingRecord=value;writeRequested=true;queueMicrotask(finish);},
                        put(value) {pendingRecord=value;writeRequested=true;queueMicrotask(finish);},
                    };
                },
                abort() {aborted=true;queueMicrotask(finish);},
            };
            return transaction;
        },
    };
    const indexedDB={open() {
        const request = {result:database};
        queueMicrotask(() => {
            if (record === undefined) request.onupgradeneeded?.();
            request.onsuccess?.();
        });
        return request;
    }};
    return {indexedDB,failNextWrite() {failNextWrite=true;}};
}

test('ordinary document termination and relaunch preserve the installation identity and v4 state', async() => {
    const wire = createWire({crypto:globalThis.crypto});
    const storage = indexedDbWithPersistentRecord();
    const cryptoObject = {randomUUID:()=> '11111111-1111-4111-8111-111111111111', subtle:globalThis.crypto.subtle};
    const first = await openInstallation({wire,indexedDB:storage.indexedDB,cryptoObject});
    const identity = first.identity;
    const state = {version:4,deskId:identity.deskId,attachments:[],gates:[],gateOrigins:[],consumers:[]};
    await first.save(state);
    first.close();
    const relaunched = await openInstallation({wire,indexedDB:storage.indexedDB,cryptoObject});
    assert.equal(relaunched.identity.deskId,identity.deskId);
    assert.equal(relaunched.identity.id,identity.id);
    assert.deepEqual(relaunched.state,state);
    relaunched.close();
});

test('failed installation state write leaves the last committed state intact', async() => {
    const wire=createWire({crypto:globalThis.crypto});
    const storage=indexedDbWithPersistentRecord();
    const initial=await openInstallation({wire,indexedDB:storage.indexedDB});
    const identity=initial.identity;
    const committed={version:4,deskId:identity.deskId,attachments:[],gates:[],gateOrigins:[],consumers:[]};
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
    const deleted=[];
    const indexedDB={deleteDatabase(name) {
        deleted.push(name);
        const request={};
        queueMicrotask(() => {request.onblocked?.(); request.onsuccess?.();});
        return request;
    }};
    let blockedCount=0;
    const blocked=()=>{blockedCount++;};
    await deleteInstallation({indexedDB, onBlocked:blocked});
    assert.deepEqual(deleted,['pde-desk','pde-desk-v3']);
    assert.equal(blockedCount,2);
});
