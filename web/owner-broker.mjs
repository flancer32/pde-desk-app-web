/** Connect one Desk document to its origin-scoped SharedWorker discovery broker. */
export function connectOwnerBroker({SharedWorkerCtor = globalThis.SharedWorker} = {}) {
    if (typeof SharedWorkerCtor !== 'function') return null;
    let worker;
    try {
        worker = new SharedWorkerCtor(new URL('./owner-broker-worker.mjs', import.meta.url),
            {type:'module', name:'pde-desk-owner-discovery'});
    } catch {
        return null;
    }
    const port = worker.port;
    /** @type {string|null} */ let registeredRuntimeId = null;
    /** @type {Array<(message:any)=>void>} */ const listeners = [];
    /** @type {Map<string,{resolve:(value:any)=>void,reject:(error:Error)=>void,timer:ReturnType<typeof setTimeout>}>} */ const pending = new Map();
    let closed = false;
    /** @param {string} id @param {string} message */
    const fail = (id, message) => {
        const item = pending.get(id);
        if (!item) return;
        clearTimeout(item.timer);
        pending.delete(id);
        item.reject(Error(message));
    };
    port.onmessage = event => {
        const message = event.data;
        if (message?.type === 'ping') {
            port.postMessage({type:'pong', requestId:message.requestId, runtimeId:registeredRuntimeId});
            return;
        }
        const id = message?.requestId;
        if (id && pending.has(id)) {
            const item = pending.get(id);
            if (!item) return;
            clearTimeout(item.timer);
            pending.delete(id);
            if (message.type === 'error') item.reject(Error(message.message));
            else item.resolve(message);
        }
        for (const listener of listeners) listener(message);
    };
    port.start();
    let sequence = 0;
    /** @param {string} type @param {object} [extra] @param {number} [timeoutMs] */
    function request(type, extra = {}, timeoutMs = 1200) {
        const requestId = `${Date.now().toString(36)}-${(++sequence).toString(36)}`;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => fail(requestId, 'Desk owner broker did not respond'), timeoutMs);
            pending.set(requestId, {resolve, reject, timer});
            port.postMessage({type, requestId, ...extra});
        });
    }
    return Object.freeze({
        async discover() {
            const result = await request('discover');
            return result.type === 'owner' ? result : null;
        },
        /** @param {string} runtimeId */
        async register(runtimeId) {
            const result = await request('register', {runtimeId});
            if (result.type !== 'registered') throw Error('Desk owner registration failed');
            registeredRuntimeId = runtimeId;
        },
        async ping() {
            const result = await request('ping');
            return result.runtimeId;
        },
        /** @param {(message:any)=>void} listener */
        onState(listener) { listeners.push(listener); },
        close() {
            if (closed) return;
            closed = true;
            for (const id of pending.keys()) fail(id, 'Desk owner broker closed');
            port.postMessage({type:'close'});
            port.close();
        },
    });
}
