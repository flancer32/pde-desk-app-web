import test from 'node:test';
import assert from 'node:assert/strict';
import {openInstallation} from '../../web/storage.mjs';
import {createWire} from '../Runtime.mjs';

function indexedDbWithPersistentRecord() {
    let record;
    const database = {
        createObjectStore() {},
        close() {},
        transaction() {
            const transaction = {objectStore() {
                return {
                    get() {
                        const request = {};
                        queueMicrotask(() => {
                            request.result = record;
                            request.onsuccess?.();
                            queueMicrotask(() => transaction.oncomplete?.());
                        });
                        return request;
                    },
                    add(value) {record = value;},
                    put(value) {
                        record = value;
                        queueMicrotask(() => transaction.oncomplete?.());
                    },
                };
            }};
            return transaction;
        },
    };
    return {open() {
        const request = {result:database};
        queueMicrotask(() => {
            if (record === undefined) request.onupgradeneeded?.();
            request.onsuccess?.();
        });
        return request;
    }};
}

test('ordinary document termination and relaunch preserve the installation identity and state', async() => {
    const wire = createWire({crypto:globalThis.crypto});
    const indexedDB = indexedDbWithPersistentRecord();
    const cryptoObject = {randomUUID:()=> '11111111-1111-4111-8111-111111111111', subtle:globalThis.crypto.subtle};
    const first = await openInstallation({wire,indexedDB,cryptoObject});
    const identity = first.identity;
    const state = {version:3, deskId:identity.deskId, attachments:[], gates:[], accesses:[]};
    await first.save(state);
    first.close();
    const relaunched = await openInstallation({wire,indexedDB,cryptoObject});
    assert.equal(relaunched.identity.deskId,identity.deskId);
    assert.equal(relaunched.identity.id,identity.id);
    assert.deepEqual(relaunched.state,state);
    relaunched.close();
});
