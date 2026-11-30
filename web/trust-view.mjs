/** The launched tab is a view over its Desk iframe owner; it never opens local state. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
/** @param {any} value @param {string} fields */
const exact = (value,fields) => value && typeof value === 'object' && !Array.isArray(value) &&
    Object.getPrototypeOf(value)===Object.prototype && Object.keys(value).sort().join(',') === fields.split(',').sort().join(',');
/** @param {any} value */
const withinLimit = value => {
    try {return new TextEncoder().encode(JSON.stringify(value)).byteLength<=65536;} catch {return false;}
};

/** @param {Crypto} cryptoObject @returns {string} */
function token(cryptoObject) {
    const bytes=cryptoObject.getRandomValues(new Uint8Array(32));
    return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

/** @param {JsonWebKey} publicJwk @param {Crypto} cryptoObject @returns {Promise<string>} */
async function thumbprint(publicJwk,cryptoObject) {
    const canonical=JSON.stringify({crv:'Ed25519',kty:'OKP',x:publicJwk.x});
    const digest=await cryptoObject.subtle.digest('SHA-256',new TextEncoder().encode(canonical));
    return btoa(String.fromCharCode(...new Uint8Array(digest))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

/** @param {{token:string;officeOrigin:string;frameIndex:number}} launch @returns {void} */
export function startTrustView(launch) {
    Object.defineProperty(window,'__pdeDeskTrustLaunchContext',{value:launch,configurable:false});
    const application=document.getElementById('desk-app');
    const view=document.getElementById('desk-trust-view'), status=document.getElementById('trust-status');
    if (!application || !view || !status) throw Error('Desk trust view markup is incomplete');
    application.hidden=true;
    const origin=location.origin, opener=window.opener, cryptoObject=globalThis.crypto;
    const begin=/** @type {HTMLButtonElement} */ (document.getElementById('trust-begin')),
        approve=/** @type {HTMLButtonElement} */ (document.getElementById('trust-approve')),
        cancel=/** @type {HTMLButtonElement} */ (document.getElementById('trust-cancel')),
        inspect=/** @type {HTMLButtonElement} */ (document.getElementById('trust-inspect')),
        candidate=/** @type {HTMLElement} */ (document.getElementById('trust-candidate')),
        deskIdentityView=/** @type {HTMLElement} */ (document.getElementById('desk-trust-identity'));
    if (!begin || !approve || !cancel || !inspect || !candidate || !deskIdentityView)
        throw Error('Desk trust controls are incomplete');
    /** @type {MessagePort|null} */ let port=null;
    /** @type {string|null} */ let deskIdentity=null;
    /** @type {string|null} */ let deskFingerprint=null;
    /** @type {string|null} */ let pendingRequest=null;
    /** @type {any|null} */ let pendingOfficeMatch=null;
    /** @type {{gateId:string;origin:string;fingerprint:string;publicJwk:JsonWebKey}|null} */ let pendingCandidate=null;
    /** @type {ReturnType<typeof setTimeout>|undefined} */ let approvalTimer;
    let officeMatched=false,approvalUnknown=false,saving=false,closed=false;
    /** @param {string} message */
    const show=(message)=>{status.textContent=message;};
    const close=()=>{closed=true;clearTimeout(timer);clearTimeout(approvalTimer);try{port?.close();}catch{}};
    const timer=setTimeout(()=>{show('Office or the Desk owner did not respond. Close this tab and retry from Office.');close();},60000);
    if (!opener || window===opener || origin==='null') {
        show('Open this Desk view from its Office in a separate tab.');
        window.__pdeDeskReady?.('trust');
        close();
        return;
    }
    const onWindowMessage=(/** @type {MessageEvent} */ event)=>{
        if (closed || event.source!==opener || event.origin!==launch.officeOrigin || !event.data || event.ports?.length) return;
        const message=event.data;
        if (exact(message,'launch,type,v') && message.type==='pde.desk.view.start' && message.v===1 && message.launch===launch.token) {
            window.removeEventListener('message',onWindowMessage);
            let frame;
            try {frame=opener.frames[launch.frameIndex];}
            catch {show('The Office opener is unavailable. Check browser COOP and retry from Office.');close();return;}
            if (!frame) {show('The Desk owner frame is unavailable. Return to Office and retry.');close();return;}
            const channel=new MessageChannel();port=channel.port1;
            const nonce=token(cryptoObject);
            port.onmessage=event=>{void receivePort(event,nonce);};
            port.onmessageerror=()=>{show('Desk owner channel was lost.');close();};
            port.start();
            try {frame.postMessage({type:'pde.desk.view.hello',v:1,launch:launch.token,nonce},origin,[channel.port2]);}
            catch {show('The Desk owner frame is unavailable. Return to Office and retry.');close();}
        }
    };
    /** @param {MessageEvent} event @param {string} nonce @returns {Promise<void>} */
    async function receivePort(event,nonce) {
        const value=event.data;
        if (closed) return;
        if (event.ports?.length || !withinLimit(value) || !value || value.v!==1) {show('Desk owner sent an invalid message.');close();return;}
        if (value.type==='pde.desk.view.ready') {
            if (!exact(value,'deskId,launch,nonce,proof,publicJwk,type,v') || value.launch!==launch.token || value.nonce!==nonce ||
                typeof value.deskId!=='string' || !UUID.test(value.deskId) || value.publicJwk?.kty!=='OKP' ||
                value.publicJwk?.crv!=='Ed25519' || typeof value.publicJwk?.x!=='string' ||
                Object.keys(value.publicJwk).sort().join(',')!=='crv,kty,x' ||
                typeof value.proof!=='string' || !/^[A-Za-z0-9_-]{86}$/.test(value.proof)) {show('Desk identity proof was rejected.');close();return;}
            try {
                const key=await cryptoObject.subtle.importKey('jwk',value.publicJwk,'Ed25519',false,['verify']);
                const transcript=new TextEncoder().encode(JSON.stringify(['pde.desk.view.v1',launch.token,nonce,value.deskId,
                    value.publicJwk.kty,value.publicJwk.crv,value.publicJwk.x]));
                const signature=Uint8Array.from(atob(value.proof.replaceAll('-','+').replaceAll('_','/').padEnd(88,'=')),char=>char.charCodeAt(0));
                const canonical=btoa(String.fromCharCode(...signature)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
                if (signature.length!==64 || canonical!==value.proof || !await cryptoObject.subtle.verify('Ed25519',key,signature,transcript))
                    throw Error('Desk identity proof failed');
                deskIdentity=value.deskId;deskFingerprint=await thumbprint(value.publicJwk,cryptoObject);
                if (pendingOfficeMatch) {
                    const match=pendingOfficeMatch;pendingOfficeMatch=null;
                    if (match.deskId===deskIdentity && match.fingerprint===deskFingerprint) officeMatched=true;
                }
                if (officeMatched) clearTimeout(timer);
                deskIdentityView.textContent=officeMatched ?
                    `Office-matched Desk identity (not independent provider authentication). Desk UUID: ${deskIdentity}. Fingerprint: ${deskFingerprint}.` :
                    `Desk UUID: ${deskIdentity}. Fingerprint: ${deskFingerprint}. Waiting for Office to match this attachment.`;
                show(officeMatched ? 'Office matched the Desk identity. Gate trust can now be reviewed.' :
                    'Desk identity verified. Waiting for Office to match this attached Desk.');
                updateControls();
            } catch {show('Desk identity proof was rejected.');close();}
            return;
        }
        if (value.type==='pde.desk.trust.candidate') {
            if (!exact(value,'fingerprint,gateId,gateOrigin,identityUrl,publicJwk,request,type,v') || value.request!==pendingRequest ||
                typeof value.gateId!=='string' || value.fingerprint!==value.gateId || typeof value.gateOrigin!=='string' ||
                typeof value.identityUrl!=='string' || value.identityUrl!==value.gateOrigin+'/api/publisher/identity' ||
                value.publicJwk?.kty!=='OKP' || value.publicJwk?.crv!=='Ed25519' || typeof value.publicJwk?.x!=='string' ||
                Object.keys(value.publicJwk).sort().join(',')!=='crv,kty,x') {
                show('Gate evidence could not be displayed.');close();return;
            }
            pendingCandidate={gateId:value.gateId,origin:value.gateOrigin,fingerprint:value.fingerprint,publicJwk:value.publicJwk};
            const link=document.createElement('a');link.href=value.identityUrl;link.target='_blank';link.rel='noreferrer';
            link.textContent=value.identityUrl;
            const key=document.createElement('pre');key.textContent=JSON.stringify(value.publicJwk,null,2);
            candidate.replaceChildren(document.createTextNode(`Gate origin: ${value.gateOrigin}\nFingerprint: ${value.fingerprint}\nPublic key:\n`),key,
                document.createTextNode('\nIdentity endpoint: '),link);
            approve.disabled=!officeMatched;show('Review the Gate origin, fingerprint, and full public key, then approve if you trust this Gate.');updateControls();
            return;
        }
        if (value.type==='pde.desk.trust.result' && exact(value,'gateId,request,status,type,v') && value.request===pendingRequest) {
            clearTimeout(approvalTimer);saving=false;
            if (value.status==='trusted' && value.gateId===pendingCandidate?.gateId) {
                approvalUnknown=false;inspect.hidden=true;show(`Gate ${value.gateId} is trusted by this Desk.`);
                pendingCandidate=null;pendingRequest=null;candidate.replaceChildren();
            }
            else if (value.status==='unknown' && value.gateId===pendingCandidate?.gateId) {approvalUnknown=true;show('The save result is unknown. Check the Desk owner state before retrying.');inspect.hidden=false;}
            else {show('Desk owner returned an invalid result.');close();}
            updateControls();return;
        }
        if (value.type==='pde.desk.trust.inspected' && exact(value,'gateId,origin,request,status,type,v') && value.request===pendingRequest) {
            if (value.gateId!==pendingCandidate?.gateId || value.origin!==pendingCandidate?.origin ||
                !['trusted','untrusted','unknown'].includes(value.status)) {show('Desk owner returned an invalid inspection result.');close();return;}
            show(value.status==='trusted' ? `Gate ${value.gateId} is trusted by this Desk.` :
                value.status==='untrusted' ? `Gate ${value.gateId} is not trusted by this Desk.` : 'Desk owner state is unavailable.');
            if (value.status==='trusted' || value.status==='untrusted') {
                pendingRequest=null;pendingCandidate=null;candidate.replaceChildren();approvalUnknown=false;inspect.hidden=true;
            }
            updateControls();return;
        }
        if (value.type==='pde.desk.trust.error' && exact(value,'code,request,type,v') && value.request===pendingRequest) {
            if (value.code==='unknown') {
                clearTimeout(approvalTimer);
                saving=false;approvalUnknown=true;show('The save result is unknown. Check the Desk owner state before retrying.');
                inspect.hidden=false;updateControls();return;
            }
            clearTimeout(approvalTimer);saving=false;approvalUnknown=false;inspect.hidden=true;
            show(`Gate trust was not saved (${value.code}). Start a new attempt when ready.`);
            pendingRequest=null;pendingCandidate=null;candidate.replaceChildren();updateControls();return;
        }
        show('Desk owner sent an unknown message.');close();
    }
    const updateControls=()=>{
        const connected=!closed && !!port && !!deskIdentity && officeMatched;
        begin.disabled=!connected || !!pendingRequest;
        approve.disabled=!connected || !pendingCandidate || !pendingRequest || saving || approvalUnknown;
        cancel.disabled=!pendingRequest || saving;
    };
    begin.addEventListener('click',()=>{
        if (!port || !officeMatched || pendingRequest) return;
        pendingRequest=token(cryptoObject);pendingCandidate=null;inspect.hidden=true;candidate.replaceChildren();
        port.postMessage({type:'pde.desk.trust.begin',v:1,request:pendingRequest});show('Requesting signed Gate evidence through the attached Office…');updateControls();
    });
    approve.addEventListener('click',()=>{
        if (!port || !pendingCandidate || !pendingRequest || !officeMatched) return;
        port.postMessage({type:'pde.desk.trust.approve',v:1,request:pendingRequest,gateId:pendingCandidate.gateId,
            fingerprint:pendingCandidate.fingerprint});
        saving=true;approve.disabled=true;cancel.disabled=true;show('Saving Gate trust in the Desk installation…');
        clearTimeout(approvalTimer);
        approvalTimer=setTimeout(()=>{
            if (!saving || !pendingRequest) return;
            saving=false;approvalUnknown=true;inspect.hidden=false;
            show('The save result is unknown. Check the Desk owner state before retrying.');updateControls();
        },30000);
    });
    cancel.addEventListener('click',()=>{
        if (!port || !pendingRequest || saving) return;
        port.postMessage({type:'pde.desk.trust.cancel',v:1,request:pendingRequest});
        pendingRequest=null;pendingCandidate=null;candidate.replaceChildren();show('Gate trust attempt cancelled.');updateControls();
    });
    inspect.addEventListener('click',()=>{
        if (!port || !pendingRequest || !pendingCandidate) return;
        port.postMessage({type:'pde.desk.trust.inspect',v:1,request:pendingRequest,gateId:pendingCandidate.gateId,
            origin:pendingCandidate.origin});show('Checking the Desk owner state…');
    });
    const onMatch=(/** @type {MessageEvent} */ event)=>{
        if (closed || event.source!==opener || event.origin!==launch.officeOrigin || event.ports?.length) return;
        const message=event.data;
        if (!exact(message,'deskId,fingerprint,launch,type,v') || message.type!=='pde.desk.view.match' || message.v!==1 ||
            message.launch!==launch.token) return;
        if (!deskIdentity) {pendingOfficeMatch=message;return;}
        if (message.deskId!==deskIdentity || message.fingerprint!==deskFingerprint) {
            show('Office did not match the attached Desk identity. Trust controls remain disabled.');return;
        }
        officeMatched=true;show('Office matched the Desk identity. Gate trust can now be reviewed.');updateControls();
        clearTimeout(timer);
    };
    const onPageHide=()=>{
        if (port && pendingRequest) try {port.postMessage({type:'pde.desk.trust.cancel',v:1,request:pendingRequest});} catch {}
        window.removeEventListener('message',onWindowMessage);window.removeEventListener('message',onMatch);close();
    };
    window.addEventListener('message',onWindowMessage);window.addEventListener('message',onMatch);
    window.addEventListener('pagehide',onPageHide,{once:true});
    window.__pdeDeskReady?.('trust');
    try {opener.postMessage({type:'pde.desk.view.loaded',v:1,launch:launch.token},launch.officeOrigin);}
    catch {show('The Office opener is unavailable. Check browser COOP and retry from Office.');close();return;}
    show('Waiting for Office to start the Desk owner handshake.');updateControls();
}

export const __deps__ = Object.freeze({startTrustView:Object.freeze({})});
