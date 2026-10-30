/** An explicitly approved MessagePort authenticates this particular Office attachment channel. */
export function installOfficeBridge({desk, windowObject = window, trustedOfficeOrigins = [], approveAttachment}) {
    if (typeof approveAttachment !== 'function') throw Error('Person attachment approval capability required');
    const bindings = new Map();
    let closed = false;
    const accept = async event => {
        const m = event.data;
        if (closed || event.source !== windowObject.parent || !trustedOfficeOrigins.includes(event.origin) ||
            m?.type !== 'pde.attach' || typeof m.office !== 'string' || typeof m.desk !== 'string' ||
            typeof m.communication !== 'string' || !event.ports?.[0]) return;
        const port = event.ports[0];
        try {
            // Origin/UUID assertions alone never create an attachment: Person approves this live peer.
            const prior = desk.snapshot().attachments.find(a => a.office === m.office);
            if (!await approveAttachment({office: m.office, desk: m.desk, label: m.label ?? m.desk,
                origin: event.origin, existing: prior ?? null, peerWindow: event.source})) throw Error('Attachment declined');
            if (closed) throw Error('Document closed');
            if (!prior) await desk.attach({office: m.office, desk: m.desk, label: m.label ?? m.desk});
            else if (prior.desk !== m.desk) throw Error('Attachment route changed');
            bindings.get(m.office)?.port.close();
            const delivery = {office: m.office, desk: m.desk, communication: m.communication};
            desk.openCommunication(delivery);
            const binding = {port, delivery}; bindings.set(m.office, binding);
            const ids = new Set();
            port.onmessage = async received => {
                const frame = received.data;
                if (closed || bindings.get(m.office) !== binding || typeof frame?.id !== 'string' ||
                    typeof frame.content !== 'string' || ids.has(frame.id) || ids.size >= 1024) return;
                ids.add(frame.id);
                try {
                    const content = await desk.receive(frame.content, delivery);
                    if (!closed && bindings.get(m.office) === binding) port.postMessage({id: frame.id, content});
                } catch {if (!closed && bindings.get(m.office) === binding) port.postMessage({id: frame.id, error: 'Desk request rejected'});}
            };
            port.start?.();
            port.postMessage({type: 'pde.attached', deskId: desk.deskId, publicJwk: desk.publicJwk});
        } catch {port.postMessage({type: 'pde.attach.refused'}); port.close();}
    };
    const listener = event => {void accept(event);};
    windowObject.addEventListener('message', listener);
    // Initial document availability only: it neither grants attachment nor precedes Invocations.
    if (windowObject.parent !== windowObject) for (const origin of trustedOfficeOrigins)
        windowObject.parent.postMessage?.({type:'pde.desk.available'}, origin);
    return {close() {
        closed = true; windowObject.removeEventListener('message', listener);
        for (const {port, delivery} of bindings.values()) {desk.closeCommunication(delivery); port.close();}
        bindings.clear();
    }};
}
