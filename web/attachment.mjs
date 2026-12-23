// @ts-check

/**
 * @namespace Pde_Desk_Web_Browser_attachment
 * @description Authenticates browser Desk attachments and owns their scoped channels.
 */

/** Attachments authenticate both browser installations before opening the Core channel. */
/** @param {any} options */
export function installOfficeBridge({verifyGateDeskTrustEvidence,desk, identity, wire, windowObject = window, trustedOfficeOrigins = [], approveAttachment,
    crypto = globalThis.crypto, proofTimeoutMs = 150000, logger,
    onBindingOpen = () => {},onBindingClose = () => {}}) {
    if (typeof approveAttachment !== 'function' || !identity?.privateKey || identity.publicJwk?.kty !== 'OKP' ||
        identity.publicJwk?.crv !== 'Ed25519' || typeof identity.publicJwk.x !== 'string' || identity.publicJwk.d !== undefined)
        throw Error('Person approval and persistent Desk signing identity required');
    const log = logger?.forSource('Pde_Desk_Web_Attachment') ?? Object.freeze({info() {},error() {}});
    const bindings = new Map(), attempts = new Map();
    let closed = false, generation = 0, offlineReconnectRejectedDiagnosticCount=0;
    /** @param {string} stage @param {string} outcome @param {Record<string,unknown>} details @param {MessageEvent} [event] */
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
    /** Request descriptive data only for exact Consumer relationships already stored by Desk Core.
     * @param {any} binding
     */
    const requestRelationshipMetadata=binding=>{
        if(typeof desk.listConsumerPolicies!=='function'||typeof desk.updateRelationshipMetadata!=='function')return;
        const {delivery,deskId}=binding,{office,desk:deskRoute}=delivery;
        const policies=desk.listConsumerPolicies().filter((/** @type {any} */ item)=>item.context?.deskId===deskId&&
            item.context?.office===office&&item.context?.desk===deskRoute);
        const scopes=new Map();
        if(binding.gate&&binding.account){
            scopes.set(JSON.stringify([binding.gate,binding.account]),{gate:binding.gate,account:binding.account});
        }else{
            const attachment=desk.snapshot().attachments.find((/** @type {any} */ item)=>item.office===office&&item.desk===deskRoute);
            for(const item of attachment?.officeMetadata??[])if(typeof item.gate==='string'&&typeof item.account==='string')
                scopes.set(JSON.stringify([item.gate,item.account]),{gate:item.gate,account:item.account});
        }
        binding.metadataRequests??=new Map();
        for(const scope of scopes.values()){
            const consumers=[...new Set(policies.filter((/** @type {any} */ item)=>item.context.gate===scope.gate&&item.context.account===scope.account)
                .map((/** @type {any} */ item)=>item.context.consumer))],requestId=crypto.randomUUID();
            binding.metadataRequests.set(requestId,{requestId,gate:scope.gate,account:scope.account,consumers:new Set(consumers)});
            binding.port.postMessage({type:'pde.relationship.metadata.request',v:1,requestId,gate:scope.gate,
                account:scope.account,office,desk:deskRoute,deskId,consumers});
        }
    };
    /** Accept the installation scope offered over a verified offline Office channel.
     * @param {any} binding @param {any} value
     */
    const acceptRelationshipMetadataScope=(binding,value)=>{
        const {delivery,deskId}=binding,{office,desk:deskRoute}=delivery;
        if(binding.offlineReconnect!==true||bindings.get(office)!==binding||value?.type!=='pde.relationship.metadata.scope'||value.v!==1||
            !exact(value,'account,desk,deskId,gate,observedAt,office,type,v')||!validToken(value.gate)||!uuid(value.account)||
            value.office!==office||value.desk!==deskRoute||value.deskId!==deskId||!Number.isSafeInteger(value.observedAt)||value.observedAt<0||
            binding.gate!==undefined||binding.account!==undefined)return;
        binding.gate=value.gate;binding.account=value.account;
        requestRelationshipMetadata(binding);
    };
    /** Apply one reply only while its exact channel generation is still active.
     * @param {any} binding @param {any} value
     */
    const applyRelationshipMetadata=async(binding,value)=>{
        const pending=binding.metadataRequests?.get(value?.requestId),delivery=binding.delivery,{office,desk:deskRoute}=delivery;
        if(!pending||bindings.get(office)!==binding||value?.type!=='pde.relationship.metadata'||value.v!==1||
            value.requestId!==pending.requestId||value.gate!==pending.gate||value.account!==pending.account||value.office!==office||
            value.desk!==deskRoute||value.deskId!==binding.deskId||typeof value.officeCode!=='string'||!/^[a-z][a-z0-9_]{0,31}$/.test(value.officeCode)||
            !Number.isSafeInteger(value.officeObservedAt)||value.officeObservedAt<0||!Array.isArray(value.consumers))return;
        if(Object.keys(value).sort().join(',')!=='account,consumers,desk,deskId,gate,office,officeCode,officeObservedAt,requestId,type,v'||
            value.consumers.some((/** @type {any} */ item)=>!item||Object.keys(item).sort().join(',')!=='consumer,name,observedAt'||!pending.consumers.has(item.consumer)||
            item.name!==null&&typeof item.name!=='string'||!Number.isSafeInteger(item.observedAt)||item.observedAt<0)||
            new Set(value.consumers.map((/** @type {any} */ item)=>item.consumer)).size!==value.consumers.length)return;
        binding.metadataRequests.delete(value.requestId);
        await desk.updateRelationshipMetadata({delivery,gate:pending.gate,account:pending.account,office,desk:deskRoute,deskId:binding.deskId,
            officeCode:value.officeCode,officeObservedAt:value.officeObservedAt,
            consumers:value.consumers.map((/** @type {any} */ item)=>({consumer:item.consumer,name:item.name,observedAt:item.observedAt}))});
    };
    /** One active handler serves Gate Wire and relationship metadata on both reconnect paths.
     * @param {any} binding
     */
    const installActivePortHandler=binding=>{
        binding.port.onmessage=async (/** @type {MessageEvent} */ received)=>{
            const value=received.data;
            if(closed||bindings.get(binding.delivery.office)!==binding)return;
            if(value?.type==='pde.relationship.metadata.scope'){
                try{acceptRelationshipMetadataScope(binding,value);}catch{}
                return;
            }
            if(value?.type==='pde.relationship.metadata'){
                try{await applyRelationshipMetadata(binding,value);}catch{
                    log.warn?.('Office relationship metadata was not applied.',{stage:'relationship-metadata',outcome:'stale'});
                }
                return;
            }
            if(typeof value?.id!=='string'||typeof value.content!=='string')return;
            try {const content=await desk.receive(value.content,binding.delivery);if(content!==undefined&&bindings.get(binding.delivery.office)===binding)
                binding.port.postMessage({id:value.id,content});}
            catch(error){if(bindings.get(binding.delivery.office)===binding){
                const stages=['discovery.response.validation','discovery.response.signing'];
                const causes=['WIRE_INVALID_CONTENT','WIRE_JSON_TOO_LARGE','WIRE_COMPACT_TOO_LARGE',
                    'WIRE_OPERATION_COUNT_LIMIT','WIRE_TOKEN_LIMIT','WIRE_DEPTH_LIMIT','DISCOVERY_RESPONSE_FAILED'];
                const detail=/** @type {any} */ (error);
                const measurements=Object.fromEntries(['actualBytes','limitBytes','jsonBytes','actualCount','limitCount','actualDepth','limitDepth']
                    .filter(key=>Number.isSafeInteger(detail?.[key])&&detail[key]>=0&&detail[key]<=1000000000).map(key=>[key,detail[key]]));
                const discovery=stages.includes(detail?.stage)&&causes.includes(detail?.causeCode)&&
                    Number.isSafeInteger(detail?.operationCount)&&detail.operationCount>=0&&detail.operationCount<=100000&&
                    Number.isSafeInteger(detail?.durationMs)&&detail.durationMs>=0&&detail.durationMs<=86400000
                    ? {stage:detail.stage,causeCode:detail.causeCode,operationCount:detail.operationCount,durationMs:detail.durationMs,...measurements} : undefined;
                log.error('Gate request was rejected by Desk.',{stage:'desk.receive',office:binding.delivery.office,desk:binding.delivery.desk,
                    type:'invalid',outcome:'rejected',errorName:error instanceof Error?error.name:'Error',...(discovery?{discovery}:{})});
                binding.port.postMessage({id:value.id,error:'Desk request could not be completed',...(discovery?{discovery}:{})});
            }}
        };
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
    /** @param {any} value @param {string} role */ const transcriptV2 = (value, role) => new TextEncoder().encode(JSON.stringify([
        'pde.office-desk.attach.v2', role, value.gate, value.account, value.office, value.desk, value.deskId,
        value.communication, value.nonceOffice, value.nonceDesk, value.attempt, value.publisherChallengeId,
        value.publisherNonce, value.officeKeyThumbprint, value.deskKeyThumbprint,
    ]));
    /** @param {any} value @param {string} fields */ const exact = (value,fields) => value && Object.getPrototypeOf(value)===Object.prototype &&
        Object.keys(value).sort().join(',')===fields.split(',').sort().join(',');
    /** @param {any} value */ const publicEd25519 = value => exact(value,'crv,kty,x')&&value.kty==='OKP'&&value.crv==='Ed25519'&&validToken(value.x);
    /** Retire an owner-confirmed prior attachment immediately after its durable replacement.
     * @param {string} office
     */
    const retireBinding=office=>{
        const previous=bindings.get(office);
        if(!previous)return;
        bindings.delete(office);desk.closeCommunication(previous.delivery);
        onBindingClose({delivery:previous.delivery,clientId:previous.clientId});notifyOfficeOfClosedChannel(previous);previous.port.close();
    };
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
        if (current && (current.desk!==m.desk || (current.origin!==undefined&&current.origin!==event.origin) || (prior?.relationshipRevision??0)!==(current.relationshipRevision??0) ||
            current.officePublicJwk&&!sameKey(current.officePublicJwk,m.publicJwk))) throw Error('Attachment changed during proof');
        if (!current && prior) throw Error('Attachment removed during proof');
        const beforeTrust=desk.snapshot(),attachmentHistory=beforeTrust.attachmentHistory?.filter((/** @type {any} */ record)=>record.office===m.office)
            .sort((/** @type {any} */ a,/** @type {any} */ b)=>b.generation-a.generation)[0],gateHistory=beforeTrust.gateHistory?.filter((/** @type {any} */ record)=>record.gate===candidate.gateId && record.origin===candidate.origin)
            .sort((/** @type {any} */ a,/** @type {any} */ b)=>b.generation-a.generation)[0],gateRecordKnown=beforeTrust.gates.some((/** @type {any} */ record)=>record.gate===candidate.gateId),
            gateHistoryKnown=beforeTrust.gateHistory?.some((/** @type {any} */ record)=>record.gate===candidate.gateId || record.origin===candidate.origin),gateWasTrusted=beforeTrust.gates.some((/** @type {any} */ record)=>record.gate===candidate.gateId &&
            sameKey(record.publicJwk,candidate.publicJwk)) && beforeTrust.gateOrigins?.some((/** @type {any} */ record)=>record.origin===candidate.origin &&
            record.gate===candidate.gateId);
        // The approval prompt can be open while another Desk view removes or
        // replaces Gate trust. Capture the exact relevant records and refuse a
        // stale decision instead of reporting a trust state that was never
        // committed for this attachment attempt.
        const gateStateSignature = (/** @type {any} */ state) => JSON.stringify({
            gates:(state.gates??[]).filter((/** @type {any} */ record)=>record.gate===candidate.gateId)
                .map((/** @type {any} */ record)=>({gate:record.gate,publicJwk:record.publicJwk})).sort((/** @type {any} */ a,/** @type {any} */ b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))),
            gateOrigins:(state.gateOrigins??[]).filter((/** @type {any} */ record)=>record.gate===candidate.gateId || record.origin===candidate.origin)
                .map((/** @type {any} */ record)=>({gate:record.gate,origin:record.origin})).sort((/** @type {any} */ a,/** @type {any} */ b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))),
            gateHistory:(state.gateHistory??[]).filter((/** @type {any} */ record)=>record.gate===candidate.gateId || record.origin===candidate.origin)
                .map((/** @type {any} */ record)=>({gate:record.gate,origin:record.origin,generation:record.generation,state:record.state})).sort((/** @type {any} */ a,/** @type {any} */ b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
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
        const attachmentUpdated=!current||!current.officePublicJwk||current.origin===undefined;
        let revision=current?.relationshipRevision??0;
        if (!current) revision=await desk.attach({office:m.office,desk:m.desk,label:m.label,origin:event.origin,officePublicJwk:m.publicJwk,
            ...(requiresAttachmentReestablishment ? {confirmed:true} : {}),
            expectedAttachmentRevision:state.attachmentRevision??0,validateCurrent:currentAttempt});
        else if (!current.officePublicJwk || current.origin===undefined) {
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
            attachment:attachmentUpdated?'committed':'existing',gateTrust:gateWasTrusted?'existing':'committed'};
        if(typeof desk.activateCommunication!=='function')throw Error('Desk owner activation guard unavailable');
        await desk.activateCommunication(delivery,{expectedRelationshipRevision:revision,
            validateCurrent:()=>currentAttempt()&&gateIsTrusted(desk.snapshot()),publish(){
                if(!currentAttempt()||!gateIsTrusted(desk.snapshot()))throw Error('Attachment attempt or Gate trust changed before activation');
                binding={port,delivery,deskId:m.deskId,origin:event.origin,generation:++generation,clientId:event.runtimeClientId??null,
                    gate:candidate.gateId,account:m.account};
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
        if(previous&&previous!==binding){desk.closeCommunication(previous.delivery);
            onBindingClose({delivery:previous.delivery,clientId:previous.clientId});notifyOfficeOfClosedChannel(previous);previous.port.close();}
        installActivePortHandler(binding);
        try{requestRelationshipMetadata(binding);}catch{}
    };
    /** Accept only an existing owner-local attachment; this path never reads or writes Gate trust.
     * @param {MessageEvent} event @param {any} m
     */
    const acceptReconnect = async (event,m) => {
        const port=event.ports?.[0];
        const refuse=()=>{for(const transferred of event.ports??[])try{transferred.close();}catch{}};
        const ownOrigin=windowObject.location?.origin;
        let parsedOwnOrigin;
        /** @param {string} reason */ const reportRefusal=reason=>{offlineReconnectDiagnostic('request','refused',{origin:event.origin,reason},event);refuse();};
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
                const binding={port,delivery,deskId:m.deskId,origin:event.origin,generation:++generation,clientId:attempt.clientId,offlineReconnect:true};
                const previous=bindings.get(m.office);
                bindings.set(m.office,binding);
                installActivePortHandler(binding);
                try {port.postMessage({type:'pde.reconnect.ready',v:1,...common});}
                catch(error){if(previous)bindings.set(m.office,previous);else bindings.delete(m.office);throw error;}
                if(previous){onBindingClose({delivery:previous.delivery,clientId:previous.clientId});
                    notifyOfficeOfClosedChannel(previous);previous.port.close();}
                onBindingOpen({delivery,clientId:binding.clientId});
                try{requestRelationshipMetadata(binding);}catch{}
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
            m?.type !== 'pde.attach' || m.v!==2 || !uuid(m.office) || !/^[a-z][a-z0-9_]{0,31}$/.test(m.desk) ||
            !uuid(m.deskId) || !uuid(m.communication) || !uuid(m.nonceOffice)) {
            for(const transferred of event.ports??[])transferred.close();return;
        }
        if(event.ports?.length!==1){for(const transferred of event.ports??[])transferred.close();return;}
        const port=event.ports[0];
        /** @type {any} */ const attempt={port,office:m.office,desk:m.desk,deskId:m.deskId,communication:m.communication,
            clientId:event.runtimeClientId??null,cancelProof:null,protocolError:null};
        if(attempts.has(m.office)){
            try{port.postMessage({type:'pde.attach.refused',v:2,code:'busy'});}catch{}
            port.close();return;
        }
        attempts.set(m.office,attempt);
        const live=()=>!closed&&attempts.get(m.office)===attempt;
        rejectUnexpected(attempt,port,'F7 v2 attachment setup');
        try {await acceptV2(event,m,port,attempt,live);}
        catch {try{port.postMessage({type:'pde.attach.refused',v:2});}catch{}try{port.close();}catch{} }
        finally {if(attempts.get(m.office)===attempt)attempts.delete(m.office);}
    };
    const listener = (/** @type {MessageEvent} */ event) => {
        const m = event.data;
        if (event.source === windowObject.parent && m?.type==='pde.runtime.client.closed' &&
            typeof event.runtimeClientId==='string') {
            for (const [office,attempt] of attempts) if (attempt.clientId===event.runtimeClientId) {
                attempts.delete(office);attempt.cancelProof?.(Error('Desk view closed'));attempt.port.close();
            }
            for (const [office,binding] of bindings) if (binding.clientId===event.runtimeClientId) {
                bindings.delete(office);desk.closeCommunication(binding.delivery);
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

                bindings.delete(m.office); desk.closeCommunication(binding.delivery);
                onBindingClose({delivery:binding.delivery,clientId:binding.clientId});binding.port.close();
            }
            return;
        }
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
    return {close() {
        closed = true; windowObject.removeEventListener('message', listener);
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
