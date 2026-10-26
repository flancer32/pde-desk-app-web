export const DESK_ROUTES = Object.freeze(['/connect', '/monitor', '/settings', '/dashboard']);

const routeAt = pathname => DESK_ROUTES.includes(pathname) ? pathname : null;

// One document-local route state. Commits only touch browser history and subscribers;
// shared application services remain outside this module and its view lifecycle.
export function createDeskRouter({windowObject = window, documentObject = document, changed = () => {}} = {}) {
    if (!windowObject?.history || !windowObject?.location || !documentObject?.addEventListener || typeof changed !== 'function')
        throw Error('Invalid Desk router dependencies');
    let route = routeAt(windowObject.location.pathname), revision = 0, lastSequence = 0, started = false, closed = false;
    const listeners = new Set();
    let queue = Promise.resolve();

    const snapshot = () => Object.freeze({route, revision});
    const publish = source => {
        const value = snapshot();
        try {/** @type {Function} */ (changed)(Object.freeze({...value, source}));} catch {}
        for (const listener of listeners) {try {listener(value, source);} catch {}}
    };
    const commit = (next, source, writeHistory) => {
        if (closed) return {status:'unavailable', code:'not-ready', ...snapshot()};
        if (next !== null && !DESK_ROUTES.includes(next)) return {status:'rejected', code:'invalid-route', ...snapshot()};
        if (writeHistory) {
            if (writeHistory === 'replace') windowObject.history.replaceState(null, '', next ?? '/');
            else windowObject.history.pushState(null, '', next ?? '/');
        }
        if (route === next) return {status:'applied', code:'ok', ...snapshot()};
        if (revision >= Number.MAX_SAFE_INTEGER) return {status:'unavailable', code:'not-ready', ...snapshot()};
        route = next;
        revision++;
        publish(source);
        return {status:'applied', code:'ok', ...snapshot()};
    };
    const onPopState = () => commit(routeAt(windowObject.location.pathname), 'history', false);
    const onClick = event => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const target = event.target?.closest?.('a[data-desk-route]');
        if (!target || target.origin !== windowObject.location.origin || target.hash || target.search) return;
        const destination = target.dataset.deskRoute;
        if (!DESK_ROUTES.includes(destination) || target.pathname !== destination) return;
        event.preventDefault();
        void navigate(destination);
    };

    function start() {
        if (closed) throw Error('Desk router is closed');
        if (started) return snapshot();
        started = true;
        windowObject.addEventListener('popstate', onPopState);
        documentObject.addEventListener('click', onClick);
        if (windowObject.location.pathname === '/') {
            windowObject.history.replaceState(null, '', '/dashboard');
            route = '/dashboard';
        }
        publish('initial');
        return snapshot();
    }

    function navigate(destination) {
        const result = queue.then(() => commit(destination, 'local', 'push'));
        queue = result.then(() => undefined, () => undefined);
        return result;
    }

    function apply(destination, {expectedRevision, sequence}) {
        const result = queue.then(() => {
            if (!Number.isSafeInteger(sequence) || sequence <= lastSequence) return {status:'rejected', code:'stale-sequence', ...snapshot()};
            lastSequence = sequence;
            if (expectedRevision !== revision) return {status:'rejected', code:'stale-state', ...snapshot()};
            if (!DESK_ROUTES.includes(destination)) return {status:'rejected', code:'invalid-route', ...snapshot()};
            return commit(destination, 'presentation', destination === route ? false : 'push');
        });
        queue = result.then(() => undefined, () => undefined);
        return result;
    }

    return Object.freeze({start, navigate, apply,
        subscribe(listener) {if (typeof listener !== 'function') throw Error('Listener must be a function'); listeners.add(listener); return () => listeners.delete(listener);},
        get state() {return snapshot();},
        close() {if (closed) return; closed = true; windowObject.removeEventListener('popstate', onPopState);
            documentObject.removeEventListener('click', onClick); listeners.clear();},
    });
}
