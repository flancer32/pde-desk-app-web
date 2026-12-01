import {verifyGateDeskTrustEvidence} from './gate-trust.mjs';

/** Attachments authenticate both browser installations before opening the Core channel. */
/** @param {any} options */
export function installOfficeBridge({desk, identity, wire, windowObject = window, trustedOfficeOrigins = [], approveAttachment,
    crypto = globalThis.crypto, proofTimeoutMs = 150000, logger,
    onBindingOpen = () => {},onBindingClose = () => {}}) {
    if (typeof approveAttachment !== 'function' || !identity?.privateKey || identity.publicJwk?.kty !== 'OKP' ||
        identity.publicJwk?.crv !== 'Ed25519' || typeof identity.publicJwk.x !== 'string' || identity.publicJwk.d !== undefined)
        throw Error('Person approval and persistent Desk signing identity required');
    const log = logger?.forSource('Pde_Desk_Web_Attachment') ?? Object.freeze({info() {},error() {}});
    const bindings = new Map(), attempts = new Map(), launches = new Map();
    let closed = false, generation = 0, offlineReconnectRejectedDiagnosticCount=0;
    /** @param {string} stage @param {string} outcome @param {Record<string,unknown>} details */
    const offlineReconnectDiagnostic=(stage,outcome,details,event)=>{
        if(outcome==='refused'){
            if(offlineReconnectRejectedDiagnosticCount>=32)return;
            offlineReconnectRejectedDiagnosticCount++;
        }
        try {log.info('[PDE Desk]',{component:'desk.offline-reconnect',stage,outcome,...details});} catch {}
        const reason=typeof details?.reason==='string'&&/^[a-z0-9-]{1,80}$/.test(details.reason)?details.reason:undefined;
        try {event?.reportDiagnostic?.({component:'desk.offline-reconnect',stage,outcome,...(reason?{reason}:{})});} catch {}
    };
    /** @param {any} binding */ const notifyOfficeOfClosedChannel = binding => {
        const {office,desk,communication}=binding.delivery;
        try {binding.port.postMessage({type:'pde.channel.closed',office,desk,deskId:binding.deskId,communication});} catch {}
    };
    /** @param {any} value */ const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    /** @param {any} a @param {any} b */ const sameKey = (a, b) => a?.kty === 'OKP' && a?.crv === 'Ed25519' && typeof a.x === 'string' &&
        b?.kty === a.kty && b?.crv === a.crv && b?.x === a.x;
    const token = () => {
        const bytes=crypto.getRandomValues(new Uint8Array(32));
        return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    };
    /** @param {ArrayBuffer | Uint8Array} bytes */ const encodeSignature = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    /** @param {any} value */ const decodeSignature = value => {
        if (typeof value!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(value)) throw Error('Attachment signature invalid');
        const bytes=Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/').padEnd(88,'=')),char=>char.charCodeAt(0));
        if (bytes.length!==64||encodeSignature(bytes)!==value) throw Error('Attachment signature invalid');
        return bytes;
    };
    /** @param {any} value */ const validToken = value => {
        if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(value)) return false;
        try {
            const bytes=Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/').padEnd(44,'=')),char=>char.charCodeAt(0));
            return bytes.length===32 && btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')===value;
        } catch {return false;}
    };
    /** @param {any} value @param {string} role */ const transcriptFor = (value, role) => new TextEncoder().encode(JSON.stringify([
        'pde.office-desk.attach.v1', role, value.office, value.desk, value.deskId,
        value.communication, value.nonceOffice, value.nonceDesk,
    ]));
    /** @param {any} value @param {string} role */ const transcriptV2 = (value, role) => new TextEncoder().encode(JSON.stringify([
        'pde.office-desk.attach.v2', role, value.gate, value.account, value.office, value.desk, value.deskId,
        value.communication, value.nonceOffice, value.nonceDesk, value.attempt, value.publisherChallengeId,
        value.publisherNonce, value.officeKeyThumbprint, value.deskKeyThumbprint,
    ]));
    /** @param {any} value @param {string} fields */ const exact = (value,fields) => value && Object.getPrototypeOf(value)===Object.prototype &&
        Object.keys(value).sort().join(',')===fields.split(',').sort().join(',');
    /** @param {any} value */ const publicEd25519 = value => exact(value,'crv,kty,x')&&value.kty==='OKP'&&value.crv==='Ed25519'&&validToken(value.x);
    /** @param {any} value */ const withinLimit = value => {
        try {return new TextEncoder().encode(JSON.stringify(value)).byteLength<=65536;} catch {return false;}
    };
    /** @param {any} binding @param {any} m @returns {void} */
    const armLaunch = (binding,m) => {
        let officeUrl;
        try {officeUrl=new URL(binding.origin);} catch {return;}
        if (closed || !exact(m,'account,expiresAt,launch,type,v') || m.v!==1 || !validToken(m.launch) ||
            officeUrl.protocol!=='https:' || officeUrl.origin!==binding.origin ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(m.account) ||
            !Number.isSafeInteger(m.expiresAt) || m.expiresAt<=Date.now() || m.expiresAt>Date.now()+60000) return;
        const office=binding.delivery.office,attachment=desk.snapshot().attachments.find((/** @type {any} */ item)=>item.office===office);
        if (bindings.get(office)!==binding || !attachment || attachment.desk!==binding.delivery.desk) return;
        for (const [key,prior] of launches) if (prior.office===office) {prior.port?.close();clearTimeout(prior.timer);launches.delete(key);}
        /** @type {any} */ const entry={launch:m.launch,office,desk:binding.delivery.desk,deskId:binding.deskId,account:m.account,
            officeOrigin:binding.origin,expiresAt:m.expiresAt,binding,generation:binding.generation,attachment,used:false,requests:new Set()};
        launches.set(m.launch,entry);
        entry.timer=setTimeout(()=>{if(launches.get(entry.launch)===entry && !entry.used){entry.port?.close();launches.delete(entry.launch);}},
            Math.max(0,m.expiresAt-Date.now()));
        binding.port.postMessage({type:'pde.desk.admin.armed',v:1,launch:m.launch});
    };
    /** @param {any} entry @param {string} request @param {string} code @returns {void} */
    const trustError=(entry,request,code)=>{try{entry.port?.postMessage({type:'pde.desk.trust.error',v:1,request,code});}catch{}};
    /** @param {any} entry @param {MessageEvent} event @returns {Promise<void>} */
    const trustCommand=async (entry,event)=>{
        const value=event.data;
        if (event.ports?.length || !withinLimit(value)) {entry.port?.close();entry.port=null;return;}
        const port=entry.port;
        if (!port || launches.get(entry.launch)!==entry || entry.expiresAt<=Date.now() || bindings.get(entry.office)!==entry.binding ||
            entry.binding.generation!==entry.generation) {port?.close();return;}
        if (value?.type==='pde.desk.trust.begin' && exact(value,'request,type,v') && value.v===1 && validToken(value.request)) {
            if (entry.pending || entry.requests.has(value.request)) {trustError(entry,value.request,'changed');return;}
            entry.requests.add(value.request);
            const attempt=token();
            /** @type {any} */ const pending={request:value.request,attempt,expiresAt:Date.now()+30000};
            entry.pending=pending;
            pending.timer=setTimeout(()=>{if(entry.pending===pending){entry.pending=null;trustError(entry,pending.request,'expired');}},30000);
            try {entry.binding.port.postMessage({type:'pde.desk.admin.evidence.request',v:1,request:pending.request,attempt,
                deskId:entry.deskId,officeId:entry.office});}
            catch {clearTimeout(pending.timer);entry.pending=null;trustError(entry,pending.request,'unavailable');}
            return;
        }
        if (value?.type==='pde.desk.trust.cancel' && exact(value,'request,type,v') && value.v===1 && entry.pending?.request===value.request) {
            if (entry.pending.approving) return;
            clearTimeout(entry.pending.timer);entry.pending=null;entry.candidate=null;return;
        }
        if (value?.type==='pde.desk.trust.inspect' && exact(value,'gateId,origin,request,type,v') && value.v===1 &&
            validToken(value.request) && typeof value.origin==='string' && typeof value.gateId==='string') {
            const state=desk.snapshot(),pending=entry.pending,
                gate=state.gates.find((/** @type {any} */ record)=>record.gate===value.gateId),
                mapped=state.gateOrigins?.some((/** @type {any} */ record)=>record.origin===value.origin && record.gate===value.gateId)===true;
            port.postMessage({type:'pde.desk.trust.inspected',v:1,request:value.request,gateId:value.gateId,origin:value.origin,
                status:pending?.approving?'unknown':gate && mapped?'trusted':'untrusted'});
            return;
        }
        if (value?.type==='pde.desk.trust.approve' && exact(value,'fingerprint,gateId,request,type,v') && value.v===1 &&
            validToken(value.request) && entry.pending?.request===value.request && entry.candidate?.request===value.request) {
            if (entry.pending.approving) return;
            const pending=entry.pending,candidate=entry.candidate;
            if (candidate.expiresAt<=Date.now() || candidate.gateId!==value.gateId || candidate.fingerprint!==value.fingerprint) {
                clearTimeout(pending.timer);entry.pending=null;entry.candidate=null;trustError(entry,value.request,'expired');return;
            }
            pending.approving=true;
            let saved=false;
            try {
                const gate=await desk.trustGate(candidate.publicJwk,{origin:candidate.origin,confirmed:true,expectedAttachment:{office:entry.office,
                    desk:entry.desk,relationshipRevision:entry.attachment.relationshipRevision},expectedGateState:candidate.expectedGateState,
                    validateCurrent:()=>!closed && launches.get(entry.launch)===entry && entry.pending===pending && entry.port===port &&
                        bindings.get(entry.office)===entry.binding && entry.binding.generation===entry.generation &&
                        pending.expiresAt>Date.now() && candidate.expiresAt>Date.now()});
                saved=true;
                clearTimeout(pending.timer);entry.pending=null;entry.candidate=null;
                try {port.postMessage({type:'pde.desk.trust.result',v:1,request:value.request,gateId:gate,status:'trusted'});}
                catch {trustError(entry,value.request,'unknown');}
            } catch (error) {
                clearTimeout(pending.timer);entry.pending=null;entry.candidate=null;
                trustError(entry,value.request,saved?'unknown':/save|storage/i.test(error instanceof Error ? error.message : '')?'storage':'changed');
            }
            return;
        }
        if (port) {port.close();entry.port=null;}
    };
    /** @param {any} binding @param {any} value @returns {Promise<void>} */
    const receiveAdmin=async(binding,value)=>{
        if (!value || typeof value.type!=='string') return;
        if (value.type==='pde.desk.admin.launch') return;
        const entry=[...launches.values()].find((/** @type {any} */ candidate)=>candidate.binding===binding && candidate.pending?.request===value.request);
        if (value.type==='pde.desk.admin.evidence' && entry?.binding===binding && entry.pending?.request===value.request) {
            const pending=entry.pending;
            if (pending.expiresAt<=Date.now()) {clearTimeout(pending.timer);entry.pending=null;trustError(entry,pending.request,'expired');return;}
            if (!exact(value,'identity,proof,request,type,v') || value.v!==1) {
                clearTimeout(pending.timer);entry.pending=null;trustError(entry,pending.request,'invalid_evidence');return;
            }
            try {
                const candidate=await verifyGateDeskTrustEvidence({identity:value.identity,proof:value.proof,
                    expected:{origin:entry.officeOrigin,officeId:entry.office,deskId:entry.deskId,account:entry.account,attempt:pending.attempt},wire,crypto});
                if (entry.pending!==pending || launches.get(entry.launch)!==entry || bindings.get(entry.office)!==binding ||
                    pending.expiresAt<=Date.now()) throw Error('Desk trust candidate changed');
                const state=desk.snapshot(),mapped=state.gateOrigins?.find((/** @type {any} */ record)=>record.origin===candidate.origin);
                if (mapped && mapped.gate!==candidate.gateId) {
                    clearTimeout(pending.timer);entry.pending=null;entry.candidate=null;trustError(entry,pending.request,'changed');return;
                }
                clearTimeout(pending.timer);pending.expiresAt=Date.now()+300000;
                pending.timer=setTimeout(()=>{if(entry.pending===pending){entry.pending=null;entry.candidate=null;trustError(entry,pending.request,'expired');}},300000);
                // Keep the Gate-owned state from before the Person prompt.
                // A later revoke/re-enroll must invalidate this approval.
                entry.candidate={request:pending.request,...candidate,expectedGateState:state,expiresAt:pending.expiresAt};
                entry.port.postMessage({type:'pde.desk.trust.candidate',v:1,request:pending.request,gateOrigin:candidate.origin,
                    gateId:candidate.gateId,fingerprint:candidate.fingerprint,identityUrl:candidate.identityUrl,publicJwk:candidate.publicJwk});
                if (mapped && state.gates.some((/** @type {any} */ record)=>record.gate===candidate.gateId)) {
                    clearTimeout(pending.timer);entry.pending=null;entry.candidate=null;
                    entry.port.postMessage({type:'pde.desk.trust.result',v:1,request:pending.request,gateId:candidate.gateId,status:'trusted'});
                }
            } catch {clearTimeout(pending.timer);entry.pending=null;entry.candidate=null;trustError(entry,pending.request,'invalid_evidence');}
            return;
        }
        if (value.type==='pde.desk.admin.error' && exact(value,'code,request,type,v') && value.v===1 &&
            entry?.binding===binding && entry.pending?.request===value.request && ['unavailable','expired'].includes(value.code)) {
            clearTimeout(entry.pending.timer);entry.pending=null;trustError(entry,value.request,value.code);
        }
    };
    /** @param {any} event @returns {boolean} */
    const acceptViewHello=(/** @type {MessageEvent} */ event)=>{
        const m=event.data, ownOrigin=windowObject.location?.origin;
        if (m?.type!=='pde.desk.view.hello') return false;
        if (closed || !ownOrigin || event.origin!==ownOrigin || event.source===windowObject.parent ||
            !exact(m,'launch,nonce,type,v') || m.v!==1 || !validToken(m.launch) || !validToken(m.nonce) ||
            event.ports?.length!==1) return true;
        const entry=launches.get(m.launch);
        if (!entry || (entry.binding.clientId ?? null)!==(event.runtimeClientId ?? null) || entry.used || entry.expiresAt<=Date.now() || bindings.get(entry.office)!==entry.binding ||
            entry.binding.generation!==entry.generation || !entry.officeOrigin) {event.ports[0].close();return true;}
        entry.used=true;clearTimeout(entry.timer);entry.expiresAt=Number.MAX_SAFE_INTEGER;entry.source=event.source;entry.port=event.ports[0];
        const viewPort=entry.port;
        viewPort.onmessage=(/** @type {MessageEvent} */ received)=>{void trustCommand(entry,received);};viewPort.onmessageerror=()=>{viewPort.close();entry.port=null;};viewPort.start?.();
        void (async()=>{
            try {
                const publicJwk={kty:'OKP',crv:'Ed25519',x:identity.publicJwk.x};
                const proof=await crypto.subtle.sign('Ed25519',identity.privateKey,
                    new TextEncoder().encode(JSON.stringify(['pde.desk.view.v1',entry.launch,m.nonce,desk.deskId,'OKP','Ed25519',publicJwk.x])));
                if (launches.get(entry.launch)!==entry || bindings.get(entry.office)!==entry.binding) throw Error('Desk owner changed');
                const signature=btoa(String.fromCharCode(...new Uint8Array(proof))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
                viewPort.postMessage({type:'pde.desk.view.ready',v:1,launch:entry.launch,nonce:m.nonce,deskId:desk.deskId,publicJwk,proof:signature});
                entry.binding.port.postMessage({type:'pde.desk.admin.ready',v:1,launch:entry.launch,deskId:desk.deskId,publicJwk});
            } catch {viewPort.close();entry.port=null;}
        })();
        return true;
    };
    /** @param {string} [office] */
    const dropLaunches=office=>{
        for (const [key,entry] of launches) if (!office || entry.office===office) {
            clearTimeout(entry.timer);clearTimeout(entry.pending?.timer);entry.port?.close();launches.delete(key);
        }
    };
    /** Retire an owner-confirmed prior attachment immediately after its durable replacement.
     * @param {string} office
     */
    const retireBinding=office=>{
        dropLaunches(office);
        const previous=bindings.get(office);
        if(!previous)return;
        bindings.delete(office);desk.closeCommunication(previous.delivery);
        onBindingClose({delivery:previous.delivery,clientId:previous.clientId});notifyOfficeOfClosedChannel(previous);previous.port.close();
    };
    const windowListener=acceptViewHello;
    /** @param {any} attempt @param {MessagePort} port @param {string} stage @returns {Error} */
    const failUnexpected = (attempt,port,stage) => {
        const error=attempt.protocolError ?? Error(`Unexpected attachment message during ${stage}`);
        attempt.protocolError=error;
        const cancel=attempt.cancelProof;
        attempt.cancelProof=null;
        cancel?.(error);
        try {port.close();} catch {}
        return error;
    };
    /** @param {any} attempt @param {MessagePort} port @param {string} stage */
    const rejectUnexpected = (attempt,port,stage) => {
        port.onmessage=()=>{failUnexpected(attempt,port,stage);};
        port.onmessageerror=()=>{failUnexpected(attempt,port,`${stage} transport`);};
    };
    /** @param {MessageEvent} event @param {any} m @param {any} port @param {any} attempt @param {()=>boolean} live */
    const acceptV2 = async (event, m, port, attempt, live) => {
        const requestFields='account,communication,desk,deskId,gate,label,nonceOffice,office,publicJwk,type,v';
        if (!exact(m,requestFields) || m.v!==2 ||
            !uuid(m.account) || typeof m.gate!=='string' || !m.gate || m.gate.length>256 || typeof m.label!=='string' || m.label.length>128)
            throw Error('Invalid F7 v2 request');
        const prior=desk.snapshot().attachments.find((/** @type {any} */ item)=>item.office===m.office);
        if (!publicEd25519(m.publicJwk) || m.deskId!==desk.deskId || prior && prior.desk!==m.desk ||
            prior?.officePublicJwk && !sameKey(prior.officePublicJwk,m.publicJwk))
            throw Error('Office identity mismatch');
        const officeKey=await crypto.subtle.importKey('jwk',m.publicJwk,'Ed25519',false,['verify']);
        if (!live()) throw Error('Attachment attempt replaced');
        const attemptId=token(), nonceDesk=crypto.randomUUID(), expiresAt=Date.now()+30000;
        let publisherExpiresAt=Number.MAX_SAFE_INTEGER;
        const currentAttempt=()=>live()&&!attempt.protocolError&&Date.now()<expiresAt&&Date.now()<publisherExpiresAt;
        const pending={type:'pde.attach.pending',v:2,office:m.office,desk:m.desk,deskId:m.deskId,communication:m.communication,
            nonceOffice:m.nonceOffice,nonceDesk,attempt:attemptId};
        port.postMessage(pending); port.start?.();
        const evidence=await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error('Publisher evidence timed out')),Math.min(proofTimeoutMs,expiresAt-Date.now()));
            let received=false;
            attempt.cancelProof=(/** @type {Error} */ error)=>{clearTimeout(timer);reject(error);};
            port.onmessage=(/** @type {MessageEvent} */ event)=>{
                if(received){failUnexpected(attempt,port,'publisher evidence');return;}
                if((event.ports?.length??0)!==0){received=true;clearTimeout(timer);attempt.cancelProof=null;
                    for(const transferred of event.ports??[])try{transferred.close();}catch{}reject(Error('Publisher evidence cannot transfer ports'));return;}
                received=true;clearTimeout(timer);attempt.cancelProof=null;rejectUnexpected(attempt,port,'publisher verification');
                resolve(event.data);
            };
            port.onmessageerror=()=>{clearTimeout(timer);attempt.cancelProof=null;reject(Error('Publisher evidence unreadable'));};
        });
        const evidenceValue=evidence;
        if (!currentAttempt() || !exact(evidenceValue,'attempt,communication,desk,deskId,identity,nonceDesk,nonceOffice,office,proof,type,v') ||
            evidenceValue.type!=='pde.attach.evidence' || evidenceValue.v!==2 || evidenceValue.attempt!==attemptId || evidenceValue.office!==m.office ||
            evidenceValue.desk!==m.desk || evidenceValue.deskId!==m.deskId || evidenceValue.communication!==m.communication ||
            evidenceValue.nonceOffice!==m.nonceOffice || evidenceValue.nonceDesk!==nonceDesk) throw Error('Publisher evidence context changed');
        const candidate=await verifyGateDeskTrustEvidence({identity:evidenceValue.identity,proof:evidenceValue.proof,
            expected:{origin:event.origin,officeId:m.office,deskId:m.deskId,account:m.account,attempt:attemptId},wire,crypto});
        publisherExpiresAt=candidate.expiresAt;
        if (!currentAttempt() || candidate.gateId!==m.gate) throw Error('Attachment attempt or Gate identity changed');
        const officeKeyThumbprint=await wire.thumbprint(m.publicJwk), deskKeyThumbprint=await wire.thumbprint(identity.publicJwk);
        const challengeId=evidenceValue.proof.challengeId, publisherNonce=evidenceValue.proof.nonce;
        const common={gate:candidate.gateId,account:m.account,office:m.office,desk:m.desk,deskId:m.deskId,
            communication:m.communication,nonceOffice:m.nonceOffice,nonceDesk,attempt:attemptId,publisherChallengeId:challengeId,
            publisherNonce,officeKeyThumbprint,deskKeyThumbprint};
        const challengeProof=await crypto.subtle.sign('Ed25519',identity.privateKey,transcriptV2(common,'desk'));
        port.postMessage({type:'pde.attach.challenge',v:2,office:m.office,desk:m.desk,deskId:m.deskId,communication:m.communication,
            nonceOffice:m.nonceOffice,nonceDesk,attempt:attemptId,publisherChallengeId:challengeId,publicJwk:identity.publicJwk,
            proof:encodeSignature(challengeProof)});
        const frame=await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error('Office attachment proof timed out')),Math.min(proofTimeoutMs,expiresAt-Date.now()));
            let received=false;
            attempt.cancelProof=(/** @type {Error} */ error)=>{clearTimeout(timer);reject(error);};
            port.onmessage=(/** @type {MessageEvent} */ event)=>{
                if(received){failUnexpected(attempt,port,'Office attachment proof');return;}
                if((event.ports?.length??0)!==0){received=true;clearTimeout(timer);attempt.cancelProof=null;
                    for(const transferred of event.ports??[])try{transferred.close();}catch{}reject(Error('Office proof cannot transfer ports'));return;}
                received=true;clearTimeout(timer);attempt.cancelProof=null;rejectUnexpected(attempt,port,'Office proof verification');
                resolve(event.data);
            };
            port.onmessageerror=()=>{clearTimeout(timer);attempt.cancelProof=null;reject(Error('Office attachment proof unreadable'));};
        });
        const frameValue=frame;
        if (!currentAttempt() || !exact(frameValue,'attempt,communication,desk,deskId,nonceDesk,nonceOffice,office,proof,publisherChallengeId,publicJwk,type,v') ||
            frameValue.type!=='pde.attach.proof' || frameValue.v!==2 || frameValue.attempt!==attemptId || frameValue.office!==m.office || frameValue.desk!==m.desk ||
            frameValue.deskId!==m.deskId || frameValue.communication!==m.communication || frameValue.nonceOffice!==m.nonceOffice ||
            frameValue.nonceDesk!==nonceDesk || frameValue.publisherChallengeId!==challengeId || !sameKey(frameValue.publicJwk,m.publicJwk) ||
            !publicEd25519(frameValue.publicJwk) || !await crypto.subtle.verify('Ed25519',officeKey,decodeSignature(frameValue.proof),transcriptV2(common,'office')))
            throw Error('Office key possession proof failed');
        if (!currentAttempt()) throw Error('Attachment attempt expired during proof verification');
        const state=desk.snapshot(), current=state.attachments.find((/** @type {any} */ item)=>item.office===m.office);
        if (current && (current.desk!==m.desk || (prior?.relationshipRevision??0)!==(current.relationshipRevision??0) ||
            current.officePublicJwk&&!sameKey(current.officePublicJwk,m.publicJwk))) throw Error('Attachment changed during proof');
        if (!current && prior) throw Error('Attachment removed during proof');
        const beforeTrust=desk.snapshot(),attachmentHistory=beforeTrust.attachmentHistory?.filter((/** @type {any} */ record)=>record.office===m.office)
            .sort((a,b)=>b.generation-a.generation)[0],gateHistory=beforeTrust.gateHistory?.filter((/** @type {any} */ record)=>record.gate===candidate.gateId && record.origin===candidate.origin)
            .sort((a,b)=>b.generation-a.generation)[0],gateRecordKnown=beforeTrust.gates.some((/** @type {any} */ record)=>record.gate===candidate.gateId),
            gateHistoryKnown=beforeTrust.gateHistory?.some((/** @type {any} */ record)=>record.gate===candidate.gateId || record.origin===candidate.origin),gateWasTrusted=beforeTrust.gates.some((/** @type {any} */ record)=>record.gate===candidate.gateId &&
            sameKey(record.publicJwk,candidate.publicJwk)) && beforeTrust.gateOrigins?.some((/** @type {any} */ record)=>record.origin===candidate.origin &&
            record.gate===candidate.gateId);
        // The approval prompt can be open while another Desk view removes or
        // replaces Gate trust. Capture the exact relevant records and refuse a
        // stale decision instead of reporting a trust state that was never
        // committed for this attachment attempt.
        const gateStateSignature = (/** @type {any} */ state) => JSON.stringify({
            gates:(state.gates??[]).filter((/** @type {any} */ record)=>record.gate===candidate.gateId)
                .map((/** @type {any} */ record)=>({gate:record.gate,publicJwk:record.publicJwk})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))),
            gateOrigins:(state.gateOrigins??[]).filter((/** @type {any} */ record)=>record.gate===candidate.gateId || record.origin===candidate.origin)
                .map((/** @type {any} */ record)=>({gate:record.gate,origin:record.origin})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))),
            gateHistory:(state.gateHistory??[]).filter((/** @type {any} */ record)=>record.gate===candidate.gateId || record.origin===candidate.origin)
                .map((/** @type {any} */ record)=>({gate:record.gate,origin:record.origin,generation:record.generation,state:record.state})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
        });
        const beforeGateState=gateStateSignature(beforeTrust);
        const gateIsTrusted = (/** @type {any} */ state) => (state.gates??[]).some((/** @type {any} */ record)=>record.gate===candidate.gateId &&
            sameKey(record.publicJwk,candidate.publicJwk)) && (state.gateOrigins??[]).some((/** @type {any} */ record)=>record.origin===candidate.origin &&
            record.gate===candidate.gateId);
        const requiresAttachmentReestablishment=attachmentHistory?.state==='removed',requiresGateReestablishment=!gateWasTrusted &&
            (gateHistory?.state==='removed' || gateRecordKnown || gateHistoryKnown);
        if (!currentAttempt()) throw Error('Attachment attempt replaced');
        const verifiedState=desk.snapshot(),verifiedCurrent=verifiedState.attachments.find((/** @type {any} */ item)=>item.office===m.office);
        if (!!verifiedCurrent!==!!current || (verifiedCurrent?.relationshipRevision??0)!==(current?.relationshipRevision??0) ||
            (current && (!!verifiedCurrent?.officePublicJwk!==!!current.officePublicJwk ||
                current.officePublicJwk&&!sameKey(verifiedCurrent.officePublicJwk,current.officePublicJwk) || verifiedCurrent.origin!==current.origin)))
            throw Error('Attachment changed during approval');
        if (gateStateSignature(verifiedState)!==beforeGateState) throw Error('Gate trust changed during approval');
        if (!currentAttempt()) throw Error('Attachment attempt expired before Desk commit');
        attempt.committing=true;
        let revision=current?.relationshipRevision??0;
        if (!current) revision=await desk.attach({office:m.office,desk:m.desk,label:m.label,origin:event.origin,officePublicJwk:m.publicJwk,
            ...(requiresAttachmentReestablishment ? {confirmed:true} : {}),
            expectedAttachmentRevision:state.attachmentRevision??0,validateCurrent:currentAttempt});
        else {
            revision=await desk.replaceAttachment({office:m.office,desk:m.desk,label:m.label,origin:event.origin,officePublicJwk:m.publicJwk,
                expectedRelationshipRevision:current.relationshipRevision??0,...(!current.officePublicJwk?{confirmed:true}:{}),validateCurrent:currentAttempt});
            retireBinding(m.office);
        }
        if (!currentAttempt()) throw Error('Attachment attempt expired during Desk commit');
        const committed=desk.snapshot().attachments.find((/** @type {any} */ item)=>item.office===m.office);
        if (!committed || committed.desk!==m.desk || committed.origin!==event.origin || !sameKey(committed.officePublicJwk,m.publicJwk) ||
            committed.relationshipRevision!==revision) throw Error('Desk attachment commit not confirmed');
        if (gateStateSignature(desk.snapshot())!==beforeGateState) throw Error('Gate trust changed during attachment commit');
        let gate=candidate.gateId;
        if (!gateWasTrusted) {
            if (!currentAttempt()) throw Error('Attachment attempt expired before Gate trust commit');
            gate=await desk.trustGate(candidate.publicJwk,{origin:candidate.origin,confirmed:requiresGateReestablishment,
                expectedAttachment:{office:m.office,desk:m.desk,relationshipRevision:revision},expectedGateState:beforeTrust,
                validateCurrent:currentAttempt});
            if (!currentAttempt() || gate!==candidate.gateId || !gateIsTrusted(desk.snapshot())) throw Error('Desk Gate trust commit not confirmed');
        }
        else if (!gateIsTrusted(desk.snapshot())) throw Error('Desk Gate trust changed before channel activation');
        const delivery={office:m.office,desk:m.desk,communication:m.communication};
        /** @type {any} */ let binding;
        const previous=bindings.get(m.office);
        const attached={type:'pde.attached',v:2,office:m.office,desk:m.desk,deskId:m.deskId,communication:m.communication,
            nonceOffice:m.nonceOffice,nonceDesk,attempt:attemptId,publisherChallengeId:challengeId,
            attachment:'committed',gateTrust:gateWasTrusted?'existing':'committed'};
        if(typeof desk.activateCommunication!=='function')throw Error('Desk owner activation guard unavailable');
        await desk.activateCommunication(delivery,{expectedRelationshipRevision:revision,
            validateCurrent:()=>currentAttempt()&&gateIsTrusted(desk.snapshot()),publish(){
                if(!currentAttempt()||!gateIsTrusted(desk.snapshot()))throw Error('Attachment attempt or Gate trust changed before activation');
                binding={port,delivery,deskId:m.deskId,origin:event.origin,generation:++generation,clientId:event.runtimeClientId??null};
                bindings.set(m.office,binding);
                try {
                    onBindingOpen({delivery,clientId:binding.clientId});
                    port.postMessage(attached);
                } catch(error) {
                    if(bindings.get(m.office)===binding){if(previous)bindings.set(m.office,previous);else bindings.delete(m.office);}
                    onBindingClose({delivery,clientId:binding.clientId});
                    throw error;
                }
                return true;
            }});
        if(!binding||bindings.get(m.office)!==binding)throw Error('Desk channel publication was not retained');
        if(previous&&previous!==binding){dropLaunches(m.office);desk.closeCommunication(previous.delivery);
            onBindingClose({delivery:previous.delivery,clientId:previous.clientId});notifyOfficeOfClosedChannel(previous);previous.port.close();}
        port.onmessage=async (/** @type {MessageEvent} */ received)=>{
            const value=received.data;
            if (typeof value?.type==='string'&&value.type.startsWith('pde.desk.admin.')) {
                if (value.type==='pde.desk.admin.launch') armLaunch(binding,value); else await receiveAdmin(binding,value); return;
            }
            if (closed || bindings.get(m.office)!==binding || typeof value?.id!=='string' || typeof value.content!=='string') return;
            try {const content=await desk.receive(value.content,delivery);if(content!==undefined&&bindings.get(m.office)===binding)port.postMessage({id:value.id,content});}
            catch {if(bindings.get(m.office)===binding)port.postMessage({id:value.id,error:'Desk request could not be completed'});}
        };
    };
    /** Accept only an existing owner-local attachment; this path never reads or writes Gate trust.
     * @param {MessageEvent} event @param {any} m
     */
    const acceptReconnect = async (event,m) => {
        const port=event.ports?.[0];
        const refuse=()=>{for(const transferred of event.ports??[])try{transferred.close();}catch{}};
        const ownOrigin=windowObject.location?.origin;
        let parsedOwnOrigin;
        const reportRefusal=reason=>{offlineReconnectDiagnostic('request','refused',{origin:event.origin,reason},event);refuse();};
        try {parsedOwnOrigin=new URL(ownOrigin);} catch {reportRefusal('invalid-desk-origin');return;}
        if(closed){reportRefusal('runtime-closed');return;}
        if(event.source!==windowObject.parent){reportRefusal('wrong-parent-window');return;}
        if(!trustedOfficeOrigins.includes(event.origin)){reportRefusal('untrusted-office-origin');return;}
        if(parsedOwnOrigin.origin!==ownOrigin||parsedOwnOrigin.protocol!=='https:'&&
            !(parsedOwnOrigin.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(parsedOwnOrigin.hostname)))
            {reportRefusal('invalid-desk-origin');return;}
        if(event.ports?.length!==1){reportRefusal('unexpected-port-count');return;}
        if(!exact(m,'communication,desk,deskId,nonceOffice,office,publicJwk,type,v')||m.type!=='pde.reconnect'||m.v!==1)
            {reportRefusal('invalid-message-shape');return;}
        if(!uuid(m.office)||!uuid(m.deskId)||!uuid(m.communication)||!uuid(m.nonceOffice)||
            !/^[a-z][a-z0-9_]{0,31}$/.test(m.desk)||!publicEd25519(m.publicJwk))
            {reportRefusal('invalid-message-fields');return;}
        const details={origin:event.origin,office:m.office,desk:m.desk,deskId:m.deskId,communication:m.communication};
        if(attempts.has(m.office)){offlineReconnectDiagnostic('request','refused',{...details,reason:'attachment-busy'},event);refuse();return;}
        const initial=desk.snapshot(),prior=initial.attachments.find((/** @type {any} */ item)=>item.office===m.office),
            history=initial.attachmentHistory.filter((/** @type {any} */ item)=>item.office===m.office)
                .sort((/** @type {any} */ a,/** @type {any} */ b)=>b.generation-a.generation)[0];
        if(!prior||prior.desk!==m.desk||prior.origin!==event.origin||m.deskId!==desk.deskId||
            !Number.isSafeInteger(prior.relationshipRevision)||prior.relationshipRevision<1||!sameKey(prior.officePublicJwk,m.publicJwk)||
            history?.state!=='active'||history.desk!==m.desk){
            offlineReconnectDiagnostic('request','refused',{...details,reason:'saved-attachment-mismatch'},event);refuse();return;
        }
        offlineReconnectDiagnostic('request','received',{origin:event.origin},event);
        offlineReconnectDiagnostic('request','accepted',details,event);
        /** @type {any} */ const attempt={port,office:m.office,desk:m.desk,deskId:m.deskId,communication:m.communication,
            clientId:event.runtimeClientId??null,cancelProof:null,protocolError:null,revision:prior.relationshipRevision,protocol:'reconnect'};
        attempts.set(m.office,attempt);
        const expiresAt=Date.now()+proofTimeoutMs,currentAttempt=()=>!closed&&attempts.get(m.office)===attempt&&
            !attempt.protocolError&&expiresAt>Date.now(),nonceDesk=crypto.randomUUID();
        const common={office:m.office,desk:m.desk,deskId:m.deskId,communication:m.communication,nonceOffice:m.nonceOffice,nonceDesk};
        try {
            if(nonceDesk===m.nonceOffice)throw Error('Offline reconnect nonces must differ');
            const officeThumbprint=await wire.thumbprint(m.publicJwk),deskThumbprint=await wire.thumbprint(identity.publicJwk),
                /** @type {(role:string)=>Uint8Array} */ transcript=role=>new TextEncoder().encode(JSON.stringify(['pde.office-desk.reconnect.v1',role,event.origin,ownOrigin,
                    m.office,m.desk,m.deskId,m.communication,m.nonceOffice,nonceDesk,officeThumbprint,deskThumbprint])),
                officeKey=await crypto.subtle.importKey('jwk',m.publicJwk,'Ed25519',false,['verify']);
            if(!currentAttempt())throw Error('Offline reconnect attempt expired or was replaced');
            const deskProof=encodeSignature(await crypto.subtle.sign('Ed25519',identity.privateKey,transcript('desk')));
            if(!currentAttempt())throw Error('Offline reconnect attempt expired or was replaced');
            port.postMessage({type:'pde.reconnect.challenge',v:1,...common,publicJwk:{kty:'OKP',crv:'Ed25519',x:identity.publicJwk.x},proof:deskProof});
            offlineReconnectDiagnostic('challenge','sent',details,event);
            port.start?.();
            const officeProof=await new Promise((resolve,reject)=>{
                const timer=setTimeout(()=>reject(Error('Offline reconnect proof timed out')),proofTimeoutMs);
                let received=false;
                attempt.cancelProof=(/** @type {any} */ error)=>{clearTimeout(timer);reject(error);};
                port.onmessage=event=>{
                    if(received){failUnexpected(attempt,port,'offline reconnect proof');return;}
                    received=true;clearTimeout(timer);attempt.cancelProof=null;rejectUnexpected(attempt,port,'offline proof verification');
                    resolve({data:event.data,ports:event.ports??[]});
                };
                port.onmessageerror=()=>{clearTimeout(timer);attempt.cancelProof=null;reject(Error('Offline reconnect proof unreadable'));};
            });
            const proofData=officeProof?.data;
            if(!currentAttempt()||(officeProof?.ports?.length??0)!==0||!exact(proofData,'communication,desk,deskId,nonceDesk,nonceOffice,office,proof,type,v')||
                proofData.type!=='pde.reconnect.proof'||proofData.v!==1||proofData.office!==m.office||proofData.desk!==m.desk||
                proofData.deskId!==m.deskId||proofData.communication!==m.communication||proofData.nonceOffice!==m.nonceOffice||
                proofData.nonceDesk!==nonceDesk||!await crypto.subtle.verify('Ed25519',officeKey,decodeSignature(proofData.proof),transcript('office'))||
                !currentAttempt())throw Error('Pinned Office key possession proof failed');
            offlineReconnectDiagnostic('proof','accepted',details,event);
            const delivery={office:m.office,desk:m.desk,communication:m.communication};
            if(typeof desk.activateCommunication!=='function')throw Error('Desk owner activation guard unavailable');
            attempt.committing=true;
            await desk.activateCommunication(delivery,{expectedRelationshipRevision:attempt.revision,validateCurrent:currentAttempt,publish(){
                if(!currentAttempt())throw Error('Offline reconnect attempt expired before activation');
                const binding={port,delivery,deskId:m.deskId,origin:event.origin,generation:++generation,clientId:attempt.clientId};
                const previous=bindings.get(m.office);
                bindings.set(m.office,binding);
                port.onmessage=async received=>{
                    const value=received.data;
                    if(typeof value?.type==='string'&&value.type.startsWith('pde.desk.admin.')){
                        if(value.type==='pde.desk.admin.launch')armLaunch(binding,value);else await receiveAdmin(binding,value);return;
                    }
                    if(closed||bindings.get(m.office)!==binding||typeof value?.id!=='string'||typeof value.content!=='string')return;
                    try {const content=await desk.receive(value.content,delivery);if(content!==undefined&&bindings.get(m.office)===binding)port.postMessage({id:value.id,content});}
                    catch {if(bindings.get(m.office)===binding)port.postMessage({id:value.id,error:'Desk request could not be completed'});}
                };
                try {port.postMessage({type:'pde.reconnect.ready',v:1,...common});}
                catch(error){if(previous)bindings.set(m.office,previous);else bindings.delete(m.office);throw error;}
                if(previous){dropLaunches(m.office);onBindingClose({delivery:previous.delivery,clientId:previous.clientId});
                    notifyOfficeOfClosedChannel(previous);previous.port.close();}
                onBindingOpen({delivery,clientId:binding.clientId});
                offlineReconnectDiagnostic('channel','activated',details,event);
            }});
        } catch(error) {
            const reason=error instanceof Error&&error.message==='Offline reconnect proof timed out'?'proof-timeout':
                error instanceof Error&&error.message==='Pinned Office key possession proof failed'?'office-key-proof-failed':
                error instanceof Error&&error.message==='Offline reconnect attempt expired or was replaced'?'attempt-expired':'protocol-failed';
            offlineReconnectDiagnostic('channel','failed',{...details,reason},event);
            try{port.close();}catch{}
        } finally {if(attempts.get(m.office)===attempt)attempts.delete(m.office);}
    };

    const accept = async (/** @type {MessageEvent} */ event) => {
        const m = event.data;
        if(m?.type==='pde.reconnect'){await acceptReconnect(event,m);return;}
        if (closed || event.source !== windowObject.parent || !trustedOfficeOrigins.includes(event.origin) ||
            m?.type !== 'pde.attach' || !uuid(m.office) || !/^[a-z][a-z0-9_]{0,31}$/.test(m.desk) ||
            !uuid(m.deskId) || !uuid(m.communication) || !uuid(m.nonceOffice) || m.v!==undefined&&m.v!==1&&m.v!==2) {
            for(const transferred of event.ports??[])transferred.close();return;
        }
        if(event.ports?.length!==1){for(const transferred of event.ports??[])transferred.close();return;}
        const port = event.ports[0], initialState = desk.snapshot();
        const prior = initialState.attachments.find((/** @type {any} */ a) => a.office === m.office);
        const initialAttachmentRevision = initialState.attachmentRevision ?? 0;
        /** @type {any} */ const attempt = {port, office:m.office, desk:m.desk, deskId:m.deskId, communication:m.communication,
            clientId:event.runtimeClientId ?? null,cancelProof:null,protocolError:null};
        if (attempts.has(m.office)) {
            try {port.postMessage({type:'pde.attach.refused',...(m?.v===2?{v:2}:{}),code:'busy'});} catch {}
            port.close(); return;
        }
        attempts.set(m.office, attempt);
        const live = () => !closed && attempts.get(m.office) === attempt;
        rejectUnexpected(attempt,port,'attachment setup');
        const refuse = () => {try {port.postMessage({type:'pde.attach.refused',...(m?.v===2?{v:2}:{})});} catch {} port.close();};
        try {
            if (m.v===2) {await acceptV2(event,m,port,attempt,live);return;}
            if (m.deskId !== desk.deskId || prior && prior.desk !== m.desk ||
                !m.publicJwk || m.publicJwk.kty !== 'OKP' || m.publicJwk.crv !== 'Ed25519' ||
                typeof m.publicJwk.x !== 'string' || m.publicJwk.d !== undefined ||
                prior?.officePublicJwk && !sameKey(prior.officePublicJwk, m.publicJwk)) throw Error('Office identity mismatch');
            const candidateKey = await crypto.subtle.importKey('jwk', m.publicJwk, 'Ed25519', false, ['verify']);
            const currentAttempt=()=>live()&&!attempt.protocolError;
            if (!currentAttempt()) throw Error('Attachment attempt replaced');
            const nonceDesk = crypto.randomUUID();
            const transcriptValue = {office:m.office, desk:m.desk, deskId:m.deskId, communication:m.communication,
                nonceOffice:m.nonceOffice, nonceDesk};
            const priorHistory=initialState.attachmentHistory?.filter((/** @type {any} */ record)=>record.office===m.office)
                .sort((a,b)=>b.generation-a.generation)[0],requiresReenrollment=priorHistory?.state==='removed';
            const proof = await crypto.subtle.sign('Ed25519', identity.privateKey, transcriptFor(transcriptValue, 'desk'));
            if (!currentAttempt()) throw Error('Attachment attempt replaced');
            const challenge = {...transcriptValue, type:'pde.attach.challenge', publicJwk:identity.publicJwk, proof};
            port.postMessage(challenge);
            /** @type {any} */ const frame = await new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(Error('Office attachment proof timed out')), proofTimeoutMs);
                let received=false;
                attempt.cancelProof = (/** @type {Error} */ error) => {clearTimeout(timer); reject(error);};
                port.onmessage = (/** @type {MessageEvent} */ receivedEvent) => {
                    if(received){failUnexpected(attempt,port,'Office attachment proof');return;}
                    received=true;clearTimeout(timer); attempt.cancelProof = null;
                    rejectUnexpected(attempt,port,'Office proof verification');
                    resolve(receivedEvent.data);
                };
                port.onmessageerror = () => {clearTimeout(timer); attempt.cancelProof = null; reject(Error('Office attachment proof unreadable'));};
                port.start?.();
            });
            const frameValue=frame;
            const verified = frameValue?.proof && await crypto.subtle.verify('Ed25519', candidateKey, frameValue.proof,
                transcriptFor(transcriptValue, 'office'));
            if (!currentAttempt() || frameValue?.type !== 'pde.attach.proof' || frameValue.office !== m.office || frameValue.desk !== m.desk ||
                frameValue.deskId !== m.deskId || frameValue.communication !== m.communication || frameValue.nonceOffice !== m.nonceOffice ||
                frameValue.nonceDesk !== nonceDesk || !sameKey(frameValue.publicJwk, m.publicJwk) ||
                !verified || !currentAttempt())
                throw Error('Office key possession proof failed');
            const current = desk.snapshot().attachments.find((/** @type {any} */ a) => a.office === m.office);
            if (!!current !== !!prior || current && prior && (current.desk !== prior.desk ||
                (current.relationshipRevision ?? 0) !== (prior.relationshipRevision ?? 0) ||
                (!!current.officePublicJwk !== !!prior.officePublicJwk) ||
                current.officePublicJwk && !sameKey(current.officePublicJwk, prior.officePublicJwk)))
                throw Error('Attachment changed during approval');
            if (current?.officePublicJwk && !sameKey(current.officePublicJwk, m.publicJwk)) throw Error('Office identity changed');
            if (!current && (desk.snapshot().attachmentRevision ?? 0) !== initialAttachmentRevision)
                throw Error('Attachment state changed during approval');
            // Person reviews the Office identity only after both role proofs are valid.
            if ((!prior?.officePublicJwk || requiresReenrollment) && !await approveAttachment({office:m.office, desk:m.desk, label:m.label ?? m.desk,
                origin:event.origin, existing:current ?? null, publicJwk:m.publicJwk,
                continuity:requiresReenrollment ? 're-enrollment' : prior?.officePublicJwk ? 'matched' : 'first-authenticated-key',clientId:attempt.clientId}))
                throw Error('Attachment declined');
            if (!currentAttempt()) throw Error('Attachment attempt replaced');
            attempt.committing = true;
            let expectedRelationshipRevision = current?.relationshipRevision ?? 0;
            if (!current) expectedRelationshipRevision = await desk.attach({office:m.office, desk:m.desk, label:m.label ?? m.desk,
                origin:event.origin,officePublicJwk:m.publicJwk,...(requiresReenrollment ? {confirmed:true} : {}),
                expectedAttachmentRevision:initialAttachmentRevision});
            else if (!current.officePublicJwk) expectedRelationshipRevision = await desk.bindOfficeKey(m.office,
                m.publicJwk, prior.relationshipRevision ?? 0);
            if (!currentAttempt()) throw Error('Attachment attempt replaced');
            const committed = desk.snapshot().attachments.find((/** @type {any} */ a) => a.office === m.office);
            if (!committed || committed.desk !== m.desk || !sameKey(committed.officePublicJwk, m.publicJwk) ||
                (committed.relationshipRevision ?? 0) !== (expectedRelationshipRevision ?? 0))
                throw Error('Office attachment changed before channel activation');
            const delivery = {office:m.office, desk:m.desk, communication:m.communication};
        /** @type {any} */ const binding = {port, delivery,deskId:m.deskId,origin:event.origin,generation:++generation,
            clientId:event.runtimeClientId ?? null};
            const previous = bindings.get(m.office);
            desk.openCommunication(delivery);
            bindings.set(m.office, binding);
        if (previous) {dropLaunches(m.office);desk.closeCommunication(previous.delivery);onBindingClose({delivery:previous.delivery,clientId:previous.clientId});
            notifyOfficeOfClosedChannel(previous);previous.port.close();}
            port.onmessage = async (/** @type {MessageEvent} */ received) => {
                const value = received.data;
                if (typeof value?.type==='string' && value.type.startsWith('pde.desk.admin.')) {
                    if (value.type==='pde.desk.admin.launch') armLaunch(binding,value);
                    else await receiveAdmin(binding,value);
                    return;
                }
                if (closed || bindings.get(m.office) !== binding || typeof value?.id !== 'string' ||
                    typeof value.content !== 'string') return;
                let content;
                let type='invalid',messageId,invocationId,operation;
                try {const request=wire.inspect(value.content);type=request.type;messageId=request.id;
                    if(type==='invocation.request'){invocationId=request.body.invocation;operation=request.body.operation;}} catch {}
                try {
                    content = await desk.receive(value.content, delivery);
                }
                catch(error) {
            const errorName=error instanceof Error&&/^[A-Za-z][A-Za-z0-9]*Error$/.test(error.name)?error.name:'Error';
            const rawCode=typeof error==='object'&&error!==null&&'code' in error?error.code:undefined,
                code=typeof rawCode==='string'&&/^[A-Z][A-Z0-9_]{0,63}$/.test(rawCode)?rawCode:undefined;
                    log.error('Gate request was rejected by Desk.',{stage:'desk.receive',office:m.office,desk:m.desk,type,
                        ...(messageId?{messageId}:{}),...(invocationId?{invocationId,operation}:{}),outcome:'rejected',errorName,...(code?{code}:{})});
                    if (!closed && bindings.get(m.office) === binding) port.postMessage({id:value.id,
                        error:'Desk request could not be completed'});
                    return;
                }
                if (closed || bindings.get(m.office) !== binding) return;
                if (content !== undefined) port.postMessage({id:value.id, content});
            };
            port.postMessage({...transcriptValue, type:'pde.attached'});
            bindings.set(m.office, binding);
            onBindingOpen({delivery,clientId:binding.clientId});
        } catch {refuse();}
        finally {if (attempts.get(m.office) === attempt) attempts.delete(m.office);}
    };
    const listener = (/** @type {MessageEvent} */ event) => {
        const m = event.data;
        if (event.source === windowObject.parent && m?.type==='pde.runtime.client.closed' &&
            typeof event.runtimeClientId==='string') {
            for (const [office,attempt] of attempts) if (attempt.clientId===event.runtimeClientId) {
                attempts.delete(office);attempt.cancelProof?.(Error('Desk view closed'));attempt.port.close();
            }
            for (const [office,binding] of bindings) if (binding.clientId===event.runtimeClientId) {
                dropLaunches(office);bindings.delete(office);desk.closeCommunication(binding.delivery);
                onBindingClose({delivery:binding.delivery,clientId:binding.clientId});notifyOfficeOfClosedChannel(binding);binding.port.close();
            }
            return;
        }
        if (event.source === windowObject.parent && trustedOfficeOrigins.includes(event.origin) && m?.type === 'pde.channel.close') {
            const attempt = attempts.get(m.office);
            if (attempt && (event.runtimeClientId===undefined || attempt.clientId===event.runtimeClientId) &&
                attempt.desk === m.desk && attempt.deskId === m.deskId && attempt.communication === m.communication) {
                attempts.delete(m.office);
                attempt.cancelProof?.(Error('Attachment attempt closed'));
                attempt.port.close();
            }
            const binding = bindings.get(m.office);
            if ((event.runtimeClientId===undefined || binding?.clientId===event.runtimeClientId) &&
                m.deskId === desk.deskId && binding?.delivery.desk === m.desk &&
                binding.delivery.communication === m.communication) {
                dropLaunches(m.office);
                bindings.delete(m.office); desk.closeCommunication(binding.delivery);
                onBindingClose({delivery:binding.delivery,clientId:binding.clientId});binding.port.close();
            }
            return;
        }
        if (acceptViewHello(event)) return;
        void accept(event);
    };
    /** Relay signed Wire bytes unchanged, using their signed message ID as transport correlation. */
    /** @param {any} binding @param {string} content */
    const sendWire = (binding, content) => {
        if (closed || bindings.get(binding.delivery.office) !== binding) throw Error('Desk channel is no longer current');
        const message = wire.inspect(content);
        binding.port.postMessage({id:message.id, content});
    };
    windowObject.addEventListener('message', listener);
    windowObject.addEventListener('pagehide',()=>dropLaunches(),{once:true});
    return {close() {
        closed = true; windowObject.removeEventListener('message', listener);
        dropLaunches();
        for (const {port, delivery,clientId} of bindings.values()) {
            desk.closeCommunication(delivery);onBindingClose({delivery,clientId});
            notifyOfficeOfClosedChannel({port,delivery,deskId:desk.deskId});port.close();}
        bindings.clear(); for (const attempt of attempts.values()) {
            attempt.cancelProof?.(Error('Desk document closed'));
            if(attempt.protocol!=='reconnect')try {attempt.port.postMessage({type:'pde.attach.refused'});} catch {}
            attempt.port.close();
        }
        attempts.clear();
    }};
}
export const __deps__ = Object.freeze({installOfficeBridge:Object.freeze({logger:'TeqFw_Log_Provider$'})});
