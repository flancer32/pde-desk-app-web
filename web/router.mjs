export const DESK_ROUTES = Object.freeze(['/pde/connect', '/pde/monitor', '/pde/settings', '/pde/dashboard', '/pde/about']);
export const deskRoutes = DESK_ROUTES;

/** @param {string} pathname @returns {string|null} */
const routeAt = pathname => DESK_ROUTES.includes(pathname) ? pathname : null;

// One document-local route state. Commits only touch browser history and subscribers;
// shared application services remain outside this module and its view lifecycle.
/** @param {any} options */
export function createDeskRouter({windowObject = window, documentObject = document, changed = () => {}} = {}) {
    if (!windowObject?.history || !windowObject?.location || !documentObject?.addEventListener || typeof changed !== 'function')
        throw Error('Invalid Desk router dependencies');
    let route = routeAt(windowObject.location.pathname), revision = 0, lastSequence = 0, presentationGeneration = 0,
        started = false, closed = false;
    const scopedUrl=/** @param {string|null} path */ path=>`${path??'/'}${windowObject.location.search??''}`;
    const listeners = new Set();
    let queue = Promise.resolve();

    const snapshot = () => Object.freeze({route, revision});
    /** @param {()=>any} operation */
    const enqueue = operation => {
        const result = queue.then(operation);
        queue = result.then(() => undefined, () => undefined);
        return result;
    };
    /** @param {string} source */
    const publish = source => {
        const value = snapshot();
        try {/** @type {Function} */ (changed)(Object.freeze({...value, source}));} catch {}
        for (const listener of listeners) {try {listener(value, source);} catch {}}
    };
    /** @param {string|null} next @param {string} source @param {boolean|string} writeHistory */
    const commit = (next, source, writeHistory) => {
        if (closed) return {status:'unavailable', code:'not-ready', ...snapshot()};
        if (next !== null && !DESK_ROUTES.includes(next)) return {status:'rejected', code:'invalid-route', ...snapshot()};
        if (route === next) return {status:'applied', code:'ok', ...snapshot()};
        if (revision >= Number.MAX_SAFE_INTEGER) return {status:'unavailable', code:'not-ready', ...snapshot()};
        const before = snapshot(), after = Object.freeze({route:next, revision:revision + 1});
        // Render first so a failed History operation can restore the prior view
        // without having committed a route or emitted a state observation.
        try {/** @type {Function} */ (changed)(Object.freeze({...after, source}));}
        catch {
            try {/** @type {Function} */ (changed)(Object.freeze({...before, source}));} catch {}
            if (writeHistory === false) {
                try {windowObject.history.replaceState(null, '', scopedUrl(before.route));} catch {}
            }
            return {status:'unavailable', code:'transition-failed', ...before};
        }
        try {
            if (writeHistory === 'replace') windowObject.history.replaceState(null, '', scopedUrl(next));
            else if (writeHistory === 'push') windowObject.history.pushState(null, '', scopedUrl(next));
        } catch {
            try {/** @type {Function} */ (changed)(Object.freeze({...before, source}));} catch {}
            // popstate has already moved the URL. Restore the prior route in the
            // current entry if rendering that historical view failed.
            if (writeHistory === false) {
                try {windowObject.history.replaceState(null, '', scopedUrl(before.route));} catch {}
            }
            return {status:'unavailable', code:'transition-failed', ...before};
        }
        route = next;
        revision++;
        const value = snapshot();
        for (const listener of listeners) {try {listener(value, source);} catch {}}
        return {status:'applied', code:'ok', ...snapshot()};
    };
    const onPopState = () => {void enqueue(() => commit(routeAt(windowObject.location.pathname), 'history', false));};
    const onClick = (/** @type {MouseEvent} */ event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const target = /** @type {HTMLAnchorElement|null} */ (/** @type {Element|null} */ (event.target)?.closest('a[data-desk-route]') ?? null);
        if (!target || target.origin !== windowObject.location.origin || target.hash || target.search) return;
        const destination = target.dataset.deskRoute;
        if (typeof destination !== 'string' || !DESK_ROUTES.includes(destination) || target.pathname !== destination) return;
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
            try {windowObject.history.replaceState(null, '', scopedUrl('/pde/about')); route = '/pde/about';}
            catch {route = null;}
        }
        publish('initial');
        return snapshot();
    }

    /** @param {string} destination */
    function navigate(destination) {
        return enqueue(() => commit(destination, 'local', 'push'));
    }

    /** @param {string} destination @param {{expectedRevision:number;sequence:number;bindingId?:number}} options */
    function apply(destination, {expectedRevision, sequence, bindingId}) {
        return enqueue(() => {
            if (bindingId !== undefined && bindingId !== presentationGeneration)
                return {status:'unavailable', code:'not-ready', ...snapshot()};
            if (!Number.isSafeInteger(sequence) || sequence <= lastSequence) return {status:'rejected', code:'stale-sequence', ...snapshot()};
            lastSequence = sequence;
            if (expectedRevision !== revision) return {status:'rejected', code:'stale-state', ...snapshot()};
            if (!DESK_ROUTES.includes(destination)) return {status:'rejected', code:'invalid-route', ...snapshot()};
            return commit(destination, 'presentation', destination === route ? false : 'push');
        });
    }

    function invalidatePresentationBinding() {
        presentationGeneration++;
        return presentationGeneration;
    }

    function beginPresentationBinding() {
        const bindingId = invalidatePresentationBinding();
        const ready = enqueue(() => {
            if (bindingId === presentationGeneration) {lastSequence = 0; revision = 0;}
            return bindingId;
        });
        return Object.freeze({bindingId, ready});
    }

    return Object.freeze({start, navigate, apply, invalidatePresentationBinding, beginPresentationBinding,
        /** @param {(snapshot:any,source:string)=>void} listener */
        subscribe(listener) {if (typeof listener !== 'function') throw Error('Listener must be a function'); listeners.add(listener); return () => listeners.delete(listener);},
        get state() {return snapshot();},
        close() {if (closed) return; closed = true; windowObject.removeEventListener('popstate', onPopState);
            documentObject.removeEventListener('click', onClick); listeners.clear();},
    });
}
export const __deps__ = Object.freeze({createDeskRouter:Object.freeze({})});
