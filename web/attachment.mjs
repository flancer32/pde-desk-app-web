/** Attachments authenticate both browser installations before opening the Core channel. */
export function installOfficeBridge({desk, identity, windowObject = window, trustedOfficeOrigins = [], approveAttachment,
    crypto = globalThis.crypto, proofTimeoutMs = 150000, announceAvailability = true}) {
    if (typeof approveAttachment !== 'function' || !identity?.privateKey || identity.publicJwk?.kty !== 'OKP' ||
        identity.publicJwk?.crv !== 'Ed25519' || typeof identity.publicJwk.x !== 'string' || identity.publicJwk.d !== undefined)
        throw Error('Person approval and persistent Desk signing identity required');
    const bindings = new Map(), attempts = new Map();
    let closed = false;
    const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    const sameKey = (a, b) => a?.kty === 'OKP' && a?.crv === 'Ed25519' && typeof a.x === 'string' &&
        b?.kty === a.kty && b?.crv === a.crv && b?.x === a.x;
    const transcriptFor = (value, role) => new TextEncoder().encode(JSON.stringify([
        'pde.office-desk.attach.v1', role, value.office, value.desk, value.deskId,
        value.communication, value.nonceOffice, value.nonceDesk,
    ]));
    const accept = async event => {
        const m = event.data;
        if (closed || event.source !== windowObject.parent || !trustedOfficeOrigins.includes(event.origin) ||
            m?.type !== 'pde.attach' || !uuid(m.office) || !/^[a-z][a-z0-9_]{0,31}$/.test(m.desk) ||
            !uuid(m.deskId) || !uuid(m.communication) || !uuid(m.nonceOffice) || !event.ports?.[0]) return;
        const port = event.ports[0], initialState = desk.snapshot();
        const prior = initialState.attachments.find(a => a.office === m.office);
        const initialAttachmentRevision = initialState.attachmentRevision ?? 0;
        const attempt = {port, office:m.office, desk:m.desk, deskId:m.deskId, communication:m.communication, cancelProof:null};
        if (attempts.get(m.office)?.committing) {port.close(); return;}
        attempts.set(m.office, attempt);
        const live = () => !closed && attempts.get(m.office) === attempt;
        const refuse = () => {try {port.postMessage({type:'pde.attach.refused'});} catch {} port.close();};
        try {
            if (m.deskId !== desk.deskId || prior && prior.desk !== m.desk ||
                !m.publicJwk || m.publicJwk.kty !== 'OKP' || m.publicJwk.crv !== 'Ed25519' ||
                typeof m.publicJwk.x !== 'string' || m.publicJwk.d !== undefined ||
                prior?.officePublicJwk && !sameKey(prior.officePublicJwk, m.publicJwk)) throw Error('Office identity mismatch');
            const candidateKey = await crypto.subtle.importKey('jwk', m.publicJwk, 'Ed25519', false, ['verify']);
            if (!live()) throw Error('Attachment attempt replaced');
            const nonceDesk = crypto.randomUUID();
            const transcriptValue = {office:m.office, desk:m.desk, deskId:m.deskId, communication:m.communication,
                nonceOffice:m.nonceOffice, nonceDesk};
            // Person approval covers the exact candidate public key and its current continuity status.
            if (!await approveAttachment({office:m.office, desk:m.desk, label:m.label ?? m.desk,
                origin:event.origin, existing:prior ?? null, publicJwk:m.publicJwk,
                continuity:prior?.officePublicJwk ? 'matched' : 'first-authenticated-key'})) throw Error('Attachment declined');
            if (!live()) throw Error('Attachment attempt replaced');
            const proof = await crypto.subtle.sign('Ed25519', identity.privateKey, transcriptFor(transcriptValue, 'desk'));
            if (!live()) throw Error('Attachment attempt replaced');
            const challenge = {...transcriptValue, type:'pde.attach.challenge', publicJwk:identity.publicJwk, proof};
            port.postMessage(challenge);
            const frame = await new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(Error('Office attachment proof timed out')), proofTimeoutMs);
                attempt.cancelProof = error => {clearTimeout(timer); reject(error);};
                port.onmessage = received => {
                    clearTimeout(timer); attempt.cancelProof = null;
                    resolve(received.data);
                };
                port.onmessageerror = () => {clearTimeout(timer); attempt.cancelProof = null; reject(Error('Office attachment proof unreadable'));};
                port.start?.();
            });
            const verified = frame?.proof && await crypto.subtle.verify('Ed25519', candidateKey, frame.proof,
                transcriptFor(transcriptValue, 'office'));
            if (!live() || frame?.type !== 'pde.attach.proof' || frame.office !== m.office || frame.desk !== m.desk ||
                frame.deskId !== m.deskId || frame.communication !== m.communication || frame.nonceOffice !== m.nonceOffice ||
                frame.nonceDesk !== nonceDesk || !sameKey(frame.publicJwk, m.publicJwk) ||
                !verified || !live())
                throw Error('Office key possession proof failed');
            const current = desk.snapshot().attachments.find(a => a.office === m.office);
            if (!!current !== !!prior || current && prior && (current.desk !== prior.desk ||
                (current.relationshipRevision ?? 0) !== (prior.relationshipRevision ?? 0) ||
                (!!current.officePublicJwk !== !!prior.officePublicJwk) ||
                current.officePublicJwk && !sameKey(current.officePublicJwk, prior.officePublicJwk)))
                throw Error('Attachment changed during approval');
            if (current?.officePublicJwk && !sameKey(current.officePublicJwk, m.publicJwk)) throw Error('Office identity changed');
            if (!current && (desk.snapshot().attachmentRevision ?? 0) !== initialAttachmentRevision)
                throw Error('Attachment state changed during approval');
            attempt.committing = true;
            let expectedRelationshipRevision = current?.relationshipRevision ?? 0;
            if (!current) expectedRelationshipRevision = await desk.attach({office:m.office, desk:m.desk, label:m.label ?? m.desk,
                officePublicJwk:m.publicJwk, expectedAttachmentRevision:initialAttachmentRevision});
            else if (!current.officePublicJwk) expectedRelationshipRevision = await desk.bindOfficeKey(m.office,
                m.publicJwk, prior.relationshipRevision ?? 0);
            if (!live()) throw Error('Attachment attempt replaced');
            const committed = desk.snapshot().attachments.find(a => a.office === m.office);
            if (!committed || committed.desk !== m.desk || !sameKey(committed.officePublicJwk, m.publicJwk) ||
                (committed.relationshipRevision ?? 0) !== (expectedRelationshipRevision ?? 0))
                throw Error('Office attachment changed before channel activation');
            const delivery = {office:m.office, desk:m.desk, communication:m.communication};
            const binding = {port, delivery};
            const previous = bindings.get(m.office);
            desk.openCommunication(delivery);
            bindings.set(m.office, binding);
            if (previous) {desk.closeCommunication(previous.delivery); previous.port.close();}
            const ids = new Set();
            port.onmessage = async received => {
                const value = received.data;
                if (closed || bindings.get(m.office) !== binding || typeof value?.id !== 'string' ||
                    typeof value.content !== 'string' || ids.has(value.id) || ids.size >= 1024) return;
                ids.add(value.id);
                try {
                    const content = await desk.receive(value.content, delivery);
                    if (!closed && bindings.get(m.office) === binding) port.postMessage({id:value.id, content});
                } catch {if (!closed && bindings.get(m.office) === binding) port.postMessage({id:value.id, error:'Desk request rejected'});}
            };
            port.postMessage({...transcriptValue, type:'pde.attached'});
            bindings.set(m.office, binding);
        } catch {refuse();}
        finally {if (attempts.get(m.office) === attempt) attempts.delete(m.office);}
    };
    const listener = event => {
        const m = event.data;
        if (event.source === windowObject.parent && trustedOfficeOrigins.includes(event.origin) && m?.type === 'pde.channel.close') {
            const attempt = attempts.get(m.office);
            if (attempt && attempt.desk === m.desk && attempt.deskId === m.deskId && attempt.communication === m.communication) {
                attempts.delete(m.office);
                attempt.cancelProof?.(Error('Attachment attempt closed'));
                attempt.port.close();
            }
            const binding = bindings.get(m.office);
            if (m.deskId === desk.deskId && binding?.delivery.desk === m.desk &&
                binding.delivery.communication === m.communication) {
                bindings.delete(m.office); desk.closeCommunication(binding.delivery); binding.port.close();
            }
            return;
        }
        void accept(event);
    };
    windowObject.addEventListener('message', listener);
    const announce = () => {
        if (windowObject.parent !== windowObject) for (const origin of trustedOfficeOrigins)
            windowObject.parent.postMessage?.({type:'pde.desk.available'}, origin);
    };
    if (announceAvailability) announce();
    return {close() {
        closed = true; windowObject.removeEventListener('message', listener);
        for (const {port, delivery} of bindings.values()) {desk.closeCommunication(delivery); port.close();}
        bindings.clear(); for (const attempt of attempts.values()) {
            attempt.cancelProof?.(Error('Desk document closed'));
            try {attempt.port.postMessage({type:'pde.attach.refused'});} catch {}
            attempt.port.close();
        }
        attempts.clear();
    }, announceAvailability:announce};
}
export const __deps__ = Object.freeze({installOfficeBridge:Object.freeze({})});
