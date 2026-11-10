const maxBytes = 4096;
/** @param {any} value */
const token = value => typeof value === 'string' && /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(value);
/** @param {number} value */
const integer = value => Number.isSafeInteger(value) && value >= 0;
/** @param {any} value */
const httpsOrigin = value => {
    if (typeof value !== 'string') return false;
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && url.origin === value && !url.username && !url.password;
    } catch {return false;}
};

/** @param {any} data */
export function isPresentationEnvelope(data) {
    if (data && typeof data === 'object' && typeof data.kind === 'string') return data.kind.startsWith('presentation.');
    if (typeof data !== 'string') return false;
    if (data.length <= maxBytes) {
        try {
            const value = JSON.parse(data);
            if (value && !Array.isArray(value) && typeof value === 'object' &&
                typeof value.kind === 'string' && value.kind.startsWith('presentation.')) return true;
        } catch {}
    }
    return /"kind"\s*:\s*"presentation\./.test(data.slice(0, maxBytes));
}
export const __deps__ = Object.freeze({connectPresentationWindow:Object.freeze({})});

/** @param {any} data @returns {any|null} */
function parse(data) {
    if (typeof data !== 'string' || new TextEncoder().encode(data).byteLength > maxBytes) return null;
    try {
        const value = JSON.parse(data);
        if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
        const fields = data.match(/^\s*\{([\s\S]*)\}\s*$/)?.[1];
        if (fields === undefined) return null;
        /** @type {string[]} */ const names = [];
        let at = 0;
        while (at < fields.length) {
            while (/[\s,]/.test(fields[at] ?? '')) at++;
            if (at >= fields.length) break;
            if (fields[at] !== '"') return null;
            let end = at + 1;
            while (end < fields.length) {
                if (fields[end] === '\\') {end += 2; continue;}
                if (fields[end++] === '"') break;
            }
            if (fields[end] !== ':') return null;
            const key = JSON.parse(fields.slice(at, end));
            if (names.includes(key)) return null;
            names.push(key);
            at = end + 1;
            let depth = 0, quoted = false;
            while (at < fields.length) {
                const char = fields[at];
                if (quoted) {
                    if (char === '\\') at += 2;
                    else {if (char === '"') quoted = false; at++;}
                    continue;
                }
                if (char === '"') quoted = true;
                else if (char === '[' || char === '{') depth++;
                else if (char === ']' || char === '}') depth--;
                else if (char === ',' && depth === 0) break;
                at++;
            }
            if (at < fields.length) at++;
        }
        return names.length === Object.keys(value).length ? value : null;
    } catch {return null;}
}

/** @param {any} message @param {string} fields */
const exact = (message, fields) => message && Object.keys(message).sort().join(',') === fields.split(',').sort().join(',');
/** @param {Crypto} cryptoObject */
const randomToken = cryptoObject => {
    const bytes = new Uint8Array(32); cryptoObject.getRandomValues(bytes);
    let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};

// Desk-side v1 receiver. It owns no Trust, Grant, Session, or Resource capability.
/** @param {any} options */
export function createPresentationReceiver({channel, peerOrigin, peerWindow, documentToken, router, routes, send,
    deskId, bindingId, changed = () => {}, cryptoObject = crypto}) {
    if (!token(channel) || !httpsOrigin(peerOrigin) || !peerWindow || !token(documentToken) ||
        typeof deskId !== 'string' || !deskId || !router || !Array.isArray(routes) || typeof send !== 'function')
        throw Error('Invalid Presentation receiver dependencies');
    let closed = false, discovered = false, highestSequence = 0, applyingPresentation = false;
    /** @type {any} */ let lastCommand=null;
    const seenRequests = new Set();
    /** @type {any} */ let deferredState = null;
    /** @param {string} type @param {any} [detail] */
    const report = (type, detail = {}) => {try {/** @type {Function} */ (changed)(Object.freeze({type, ...detail}));} catch {}};
    const state = () => router.state;
    /** @param {any} message */
    const transmit = message => {
        if (closed) return;
        try {send(JSON.stringify({kind:message.kind, pv:1, channel, ...message}), peerOrigin);}
        catch {report('unavailable', {reason:'send-failed'});}
    };
    /** @param {any} snapshot */
    const emitState = snapshot => {
        if (!discovered || closed) return;
        transmit({kind:'presentation.state', document:documentToken, route:snapshot.route, revision:snapshot.revision});
    };
    const unsubscribe = router.subscribe((/** @type {any} */ snapshot,/** @type {string} */ source) => {
        if (source === 'presentation' && applyingPresentation) deferredState = snapshot;
        else emitState(snapshot);
    });

    /** @param {string} request */
    function ready(request) {
        if (!token(request) || seenRequests.has(request)) return;
        seenRequests.add(request);
        const active = state();
        discovered = true;
        transmit({kind:'presentation.ready', request, document:documentToken, deskId, status:'ready',
            routes:[...routes], route:active.route, revision:active.revision});
        report('ready', {deskId, document:documentToken});
    }

    /** @param {string} request @param {number} sequence @param {string} status @param {string} code @param {any} snapshot */
    function result(request, sequence, status, code, snapshot) {
        return {kind:'presentation.result', document:documentToken, request, sequence, status, code,
            route:snapshot.route, revision:snapshot.revision};
    }

    /** @param {any} message */
    async function navigate(message) {
        const {request, sequence, expectedRevision, route} = message;
        if (!token(request) || !integer(sequence) || !integer(expectedRevision) || typeof route !== 'string' || route.length > 64 ||
            !/^[\x00-\x7F]*$/.test(route)) return;
        const identity = JSON.stringify([request, sequence, expectedRevision, route]);
        if (lastCommand && sequence === lastCommand.sequence && request === lastCommand.request) {
            if (lastCommand.identity === identity) transmit(await lastCommand.promise);
            else transmit(result(request, sequence, 'rejected', 'stale-sequence', state()));
            return;
        }
        if (seenRequests.has(request)) {
            transmit(result(request, sequence, 'rejected', 'stale-sequence', state())); return;
        }
        if (sequence <= highestSequence) {
            transmit(result(request, sequence, 'rejected', 'stale-sequence', state())); return;
        }
        seenRequests.add(request);
        highestSequence = sequence;
        /** @type {any} */ const command = {identity, request, sequence, promise:null};
        lastCommand = command;
        command.promise = (async () => {
            let response;
            if (!routes.includes(route)) response = result(request, sequence, 'rejected', 'invalid-route', state());
            else if (expectedRevision !== state().revision) response = result(request, sequence, 'rejected', 'stale-state', state());
            else {
                applyingPresentation = true;
                deferredState = null;
                let outcome;
                try {outcome = await router.apply(route, {expectedRevision, sequence, bindingId});}
                catch {outcome = {status:'unavailable', code:'transition-failed', ...state()};}
                finally {applyingPresentation = false;}
                const mapping = outcome.status === 'applied' ? ['applied', 'ok'] :
                    outcome.code === 'stale-sequence' ? ['rejected', 'stale-sequence'] :
                        outcome.code === 'stale-state' ? ['rejected', 'stale-state'] :
                            outcome.code === 'invalid-route' ? ['rejected', 'invalid-route'] :
                                outcome.code === 'not-ready' ? ['unavailable', 'not-ready'] : ['unavailable', 'transition-failed'];
                response = result(request, sequence, mapping[0], mapping[1], state());
            }
            return response;
        })();
        const response = await command.promise;
        if (closed) return;
        transmit(response);
        if (deferredState) {const snapshot = deferredState; deferredState = null; emitState(snapshot);}
    }

    /** @param {MessageEvent} event */
    function accept(event) {
        if (closed || event?.source !== peerWindow || event?.origin !== peerOrigin) return false;
        const message = parse(event.data);
        if (!message || typeof message.kind !== 'string' || !message.kind.startsWith('presentation.')) return false;
        if (message.pv !== 1 || message.channel !== channel) return true;
        if (message.kind === 'presentation.discover') {
            if (!exact(message, 'channel,kind,pv,request')) return true;
            ready(message.request);
        } else if (message.kind === 'presentation.navigate') {
            if (!exact(message, 'channel,document,expectedRevision,kind,pv,request,route,sequence')) return true;
            if (!token(message.document) || message.document !== documentToken) return true;
            if (!discovered) return true;
            void navigate(message);
        }
        return true;
    }

    function close() {if (closed) return; closed = true; unsubscribe(); deferredState = null; lastCommand = null; report('unavailable');}
    return Object.freeze({accept, close, get state() {return Object.freeze({document:documentToken, discovered, highestSequence});}});
}

/** Listen for direct Office-to-Desk presentation discovery on the pinned parent boundary. */
/** @param {any} options */
export function connectPresentationWindow({windowObject = globalThis.window, router, deskId,
    routes, trustedOfficeOrigins = [], cryptoObject = globalThis.crypto, changed = () => {}}) {
    if (!windowObject?.addEventListener || !windowObject.parent || !router || typeof deskId !== 'string')
        throw Error('Invalid Desk Presentation window');
    if (windowObject.parent === windowObject) return Object.freeze({documentToken:null, close() {}, renewChannel() {return false;}});
    if (!Array.isArray(routes) || typeof router.invalidatePresentationBinding !== 'function' || typeof router.beginPresentationBinding !== 'function' ||
        !Array.isArray(trustedOfficeOrigins) || trustedOfficeOrigins.some(origin => !httpsOrigin(origin)))
        throw Error('Invalid Desk Presentation origins');
    const documentToken = randomToken(cryptoObject), peerWindow = windowObject.parent;
    /** @type {any} */ let receiver = null;
    /** @type {string|null} */ let pinnedOrigin = null;
    /** @type {string|null} */ let pinnedChannel = null;
    /** @type {string|null} */ let previousChannel = null;
    let closed = false, everBound = false, renewalArmed = false;
    const listener = (/** @type {MessageEvent} */ event) => {
        if (closed || event.source !== peerWindow || !trustedOfficeOrigins.includes(event.origin) ||
            typeof event.data !== 'string' || new TextEncoder().encode(event.data).byteLength > maxBytes) return;
        const message = parse(event.data);
        if (!message || Array.isArray(message) || typeof message !== 'object' ||
            message.pv !== 1 || !token(message.channel)) return;
        if (receiver) {
            if (event.origin !== pinnedOrigin || message.channel !== pinnedChannel) return;
            receiver.accept(event);
            return;
        }
        if (everBound && !renewalArmed) return;
        if (!exact(message, 'channel,kind,pv,request') || message.kind !== 'presentation.discover' || !token(message.request)) return;
        if (renewalArmed && message.channel === previousChannel) return;
        pinnedOrigin = event.origin; pinnedChannel = message.channel;
        const binding = router.beginPresentationBinding();
        receiver = createPresentationReceiver({channel:pinnedChannel, peerOrigin:pinnedOrigin, peerWindow,
            documentToken, deskId, router, routes, bindingId:binding.bindingId, cryptoObject, changed,
            send:(/** @type {string} */ bytes,/** @type {string} */ targetOrigin) => peerWindow.postMessage(bytes, targetOrigin)});
        const currentReceiver = receiver;
        everBound = true; renewalArmed = false; previousChannel = null;
        void binding.ready.then(() => {
            if (!closed && receiver === currentReceiver) currentReceiver.accept(event);
        });
    };
    windowObject.addEventListener('message', listener);
    return Object.freeze({documentToken, renewChannel() {
        if (closed || windowObject.parent !== peerWindow) return false;
        // Keep the binding invalidated by the first reset until its fresh channel arrives.
        if (renewalArmed) return true;
        previousChannel = pinnedChannel;
        router.invalidatePresentationBinding();
        receiver?.close(); receiver = null; pinnedOrigin = null; pinnedChannel = null;
        renewalArmed = true;
        try {/** @type {Function} */ (changed)(Object.freeze({type:'channel-reset', document:documentToken}));} catch {}
        return true;
    }, close() {
        if (closed) return;
        closed = true; router.invalidatePresentationBinding();
        windowObject.removeEventListener('message', listener); receiver?.close(); receiver = null;
    }});
}
