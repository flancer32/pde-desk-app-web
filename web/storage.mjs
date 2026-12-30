/** IndexedDB custody belongs to Web; Desk Core receives plain state and a save capability. */
/** @param {any} options */
export async function openInstallation({wire, indexedDB = globalThis.indexedDB, cryptoObject = globalThis.crypto}) {
    if (!indexedDB) throw Error('Desk storage unavailable');
    const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('pde-desk', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('installation');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(Error('Desk storage failed'));
        request.onblocked = () => reject(Error('Desk storage blocked'));
    });
    const read = () => new Promise((resolve, reject) => {
        const transaction = db.transaction('installation', 'readonly');
        const request = transaction.objectStore('installation').get('current');
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(Error('Desk storage read failed'));
    });
    try {
        let record = await read();
        if (record === undefined) {
            const identity = {...await wire.createIdentity(), deskId: cryptoObject.randomUUID()};
            const candidate = {identity, state: null, historyMode:'complete'};
            record = await new Promise((resolve, reject) => {
                const transaction = db.transaction('installation', 'readwrite');
                const store = transaction.objectStore('installation');
                const request = store.get('current');
                /** @type {any} */ let selected;
                request.onsuccess = () => {selected = request.result ?? candidate; if (request.result === undefined) store.add(candidate, 'current');};
                transaction.oncomplete = () => resolve(selected);
                transaction.onabort = () => reject(Error('Desk installation commit failed'));
            });
        }
        if (record?.state === undefined || record.state === null && record.historyMode !== 'complete')
            throw Error('Invalid Desk installation state');
        const identity = record?.identity;
        if (!identity || !/^[0-9a-f-]{36}$/.test(identity.deskId) || identity.publicJwk?.kty !== 'OKP' ||
            identity.publicJwk?.crv !== 'Ed25519' || typeof identity.publicJwk.x !== 'string' || identity.publicJwk.d !== undefined ||
            identity.privateKey?.type !== 'private' ||
            identity.privateKey.extractable !== false || identity.id !== await wire.thumbprint(identity.publicJwk)) throw Error('Invalid Desk installation');
        const probe = new TextEncoder().encode('PDE Desk installation possession v3');
        const signature = await cryptoObject.subtle.sign('Ed25519', identity.privateKey, probe);
        const publicKey = await cryptoObject.subtle.importKey('jwk', identity.publicJwk, 'Ed25519', false, ['verify']);
        if (!await cryptoObject.subtle.verify('Ed25519', publicKey, signature, probe)) throw Error('Desk installation key mismatch');
        return {identity, state: record.state, async save(/** @type {any} */ state) {
            await new Promise((resolve, reject) => {
                const transaction = db.transaction('installation', 'readwrite');
                transaction.objectStore('installation').put({identity, state}, 'current');
                transaction.oncomplete = () => resolve(undefined);
                transaction.onabort = () => reject(Error('Desk state commit failed'));
            });
        }, close() {db.close();}};
    } catch (error) {db.close(); throw error;}
}

/** Delete only the Desk installation database. Resource-owned databases are independent. */
/** @param {{indexedDB?:IDBFactory;onBlocked?:()=>void}} [options] */
export async function deleteInstallation({indexedDB = globalThis.indexedDB, onBlocked = () => {}} = {}) {
    if (!indexedDB) throw Error('Desk storage unavailable');
    for (const name of ['pde-desk', 'pde-desk-v3']) {
        await new Promise((resolve, reject) => {
            const request = indexedDB.deleteDatabase(name);
            request.onsuccess = () => resolve(undefined);
            request.onerror = () => reject(Error('Desk storage reset failed'));
            request.onblocked = () => onBlocked();
        });
    }
}
