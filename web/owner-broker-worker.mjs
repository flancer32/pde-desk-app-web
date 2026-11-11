/** Origin-local broker. It routes ephemeral discovery messages and owns no Desk state. */
/** @type {MessagePort|null} */ let ownerPort = null;
/** @type {string|null} */ let runtimeId = null;
/** @type {Set<MessagePort>} */ const viewers = new Set();
/** @type {Map<string,{viewer:MessagePort,requestId:string}>} */ const pendingPings = new Map();
let pingSequence = 0;

/** @param {MessagePort} port @param {any} message */
function post(port, message) {
    try { port.postMessage(message); } catch { if (port !== ownerPort) viewers.delete(port); }
}
function disconnectOwner() {
    if (!ownerPort) return;
    ownerPort = null;
    runtimeId = null;
    pendingPings.clear();
    for (const viewer of viewers) post(viewer, {type:'disconnected'});
}
/** @type {any} */ const workerScope = self;
workerScope.onconnect = (/** @type {MessageEvent} */ event) => {
    const port = event.ports[0];
    port.onmessage = (/** @type {MessageEvent} */ messageEvent) => {
        const message = messageEvent.data;
        switch (message?.type) {
            case 'discover':
                if (ownerPort) {
                    viewers.add(port);
                    post(port, {type:'owner', requestId:message.requestId, runtimeId});
                } else post(port, {type:'unavailable', requestId:message.requestId});
                break;
            case 'register':
                if (!ownerPort || ownerPort === port) {
                    ownerPort = port;
                    runtimeId = message.runtimeId;
                    post(port, {type:'registered', requestId:message.requestId});
                } else post(port, {type:'error', requestId:message.requestId, message:'Another Runtime Owner is registered'});
                break;
            case 'ping':
                if (!ownerPort || !viewers.has(port)) {
                    post(port, {type:'error', requestId:message.requestId, message:'No connected Runtime Owner'});
                    break;
                }
                {
                    const brokerRequestId = `ping-${++pingSequence}`;
                    pendingPings.set(brokerRequestId, {viewer:port, requestId:message.requestId});
                    post(ownerPort, {type:'ping', requestId:brokerRequestId});
                }
                break;
            case 'pong':
                if (port !== ownerPort) break;
                {
                    const pending = pendingPings.get(message.requestId);
                    if (pending) {
                        pendingPings.delete(message.requestId);
                        post(pending.viewer, {type:'pong', requestId:pending.requestId, runtimeId:message.runtimeId});
                    }
                }
                break;
            case 'close':
                if (port === ownerPort) disconnectOwner();
                viewers.delete(port);
                break;
        }
    };
    port.onmessageerror = () => {
        if (port === ownerPort) disconnectOwner();
        viewers.delete(port);
    };
    port.start();
};
