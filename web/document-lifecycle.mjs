/** Own browser-document Runtime resources and retire them when their document ends. */
/** @param {any} windowObject @param {{onRetire?:()=>void;onBfcacheRestore?:()=>void}} [options] */
export function createDocumentLifecycle(windowObject = globalThis.window, {onRetire = () => {}, onBfcacheRestore = () => {}} = {}) {
    if (!windowObject?.addEventListener || typeof onRetire !== 'function' || typeof onBfcacheRestore !== 'function')
        throw Error('Invalid Desk document lifecycle dependencies');
    let retired = false;
    let retirementNotified = false;
    /** @type {Map<object,{state:'active'|'closing'|'closed';promise?:Promise<void>}>} */
    const resources = new Map();

    /** @param {any} resource */
    function closeResource(resource) {
        const entry = resources.get(resource);
        if (!entry || entry.state !== 'active') return;
        entry.state = 'closing';
        try {
            const result = resource.close();
            entry.promise = Promise.resolve(result).then(() => {entry.state = 'closed';}, () => {entry.state = 'closed';});
        } catch {
            entry.state = 'closed';
        }
    }

    function retire() {
        retired = true;
        if (!retirementNotified) {
            retirementNotified = true;
            onRetire();
        }
        for (const resource of [...resources.keys()].reverse()) closeResource(resource);
        return whenClosed();
    }

    /** @param {any} resource */
    function track(resource) {
        if (resource === null || resource === undefined) return resource;
        if (!resource || typeof resource.close !== 'function') throw Error('Desk lifecycle resource must provide close()');
        if (!resources.has(resource)) resources.set(resource, {state:'active'});
        if (retired) closeResource(resource);
        return resource;
    }

    /** @param {any} resource */
    function close(resource) {
        if (resource === null || resource === undefined) return;
        track(resource);
        closeResource(resource);
    }

    /** @param {() => Promise<any>} factory */
    async function acquire(factory) {
        if (retired) return null;
        const resource = await factory();
        if (resource) track(resource);
        return resource;
    }

    async function whenClosed() {
        while (true) {
            const pending = [...resources.values()].filter(entry => entry.promise).map(entry => entry.promise);
            if (!pending.length) return;
            await Promise.all(pending);
            if ([...resources.values()].every(entry => entry.state === 'closed')) return;
        }
    }

    windowObject.addEventListener('pagehide', () => {void retire();});
    windowObject.addEventListener('pageshow', (/** @type {PageTransitionEvent} */ event) => {
        if (!event.persisted) return;
        void retire();
        onBfcacheRestore();
    });

    return Object.freeze({get retired() {return retired;}, track, close, acquire, retire, whenClosed});
}

export const __deps__ = Object.freeze({createDocumentLifecycle:Object.freeze({})});
