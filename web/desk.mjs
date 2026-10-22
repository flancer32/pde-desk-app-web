import {qualify} from './browser-codec.mjs';
import {channel} from './channel.mjs';
import {initializeIdentity} from './identity.mjs';
import * as rules from './browser-security.mjs';
import {documentClock, deskBounds} from './clock.mjs';
import {security, checkHandshakeContext, limits} from './browser-security.mjs';
import {deskHandshake} from './session.mjs';
import {validateRelationship} from './desk-core.mjs';
import {mountStorage} from './mounts.mjs';
import {helloProposal} from './browser-security.mjs';
const status = document.querySelector('#status');
const approval = document.querySelector('#approve');
const mountApproval = document.querySelector('#mount-approve');
const acceptance = document.querySelector('#acceptance');
const publication = document.querySelector('#publish');
const mountStatus = document.querySelector('#mount-status');
const revoke = document.querySelector('#revoke-call');
const showSnapshot = () => {
    const record = handshake.relationship();
    document.querySelector('#snapshot-state').textContent = JSON.stringify({authorization: record.approval.authorization,
        revision: record.snapshot.revision, grants: record.grants, snapshot: record.snapshot.snapshot, reconnectable: record.reconnectable}, null, 2);
    revoke.disabled = !record.grants.includes('call');
};
let current = null, initialized = false, openingMessage = null, failed = false;
// Install synchronously: module awaits do not delay the iframe load event.
// Retain at most one qualified Hello from the actual parent while identity opens.
window.addEventListener('message', event => {
    if (window.parent === window || event.source !== window.parent || failed) return;
    if (!initialized) {
        try {
            const origin = new URL(event.origin);
            if (origin.origin !== event.origin || !(origin.protocol === 'https:' ||
                origin.protocol === 'http:' && ['127.0.0.1', '127.0.0.2'].includes(origin.hostname))) return;
            if (typeof event.data !== 'string' || event.data.length > 131072 ||
                qualify(event.data).kind !== 'channel.hello' || openingMessage) throw Error('Invalid initial readiness');
            openingMessage = event;
        } catch {failed = true; status.textContent = 'Readiness rejected; reload required. No authority.';}
        return;
    }
    current?.accept(event);
});
window.addEventListener('pagehide', () => {failed = true; current?.invalidate();});
let installation;
try {installation = await initializeIdentity();}
catch (error) {
    status.textContent = 'Desk installation unavailable: ' + error.message + '. No temporary identity or authority.';
    throw error;
}
document.querySelector('#desk-uuid').textContent = installation.deskUuid;
document.querySelector('#public-key').value = JSON.stringify(installation.publicJwk);
document.querySelector('#fingerprint').textContent = `Current Desk key fingerprint: ${await security.thumbprint({publicJwk: installation.publicJwk})}`;
document.querySelector('#local').textContent = 'Desk-owned non-extractable Ed25519 installation key: stored identity and signature verified.';
status.textContent = failed ? 'Connection unavailable; reload required. No authority.' :
    'Installation ready; no active Office connection. Available Resource operation: Echo call.';
let mounts, mountTuple, retained, preparing = false;
let handshake;
const reject = () => {failed = true; if (current?.phase !== 'invalid') current?.invalidate(); handshake?.invalidate(); approval.disabled = true;
    mountApproval.disabled = acceptance.disabled = publication.disabled = revoke.disabled = true;
    status.textContent = 'Handshake rejected; no authority. Explicit reload/action required; no fallback.';};
current = window.parent === window || failed ? null : channel({role: 'desk', qualify, peerOrigin: null, peerWindow: window.parent,
    tuple: {account: null, office: null, desk: installation.deskUuid},
    send: (message, origin) => parent.postMessage(message, origin),
    changed: phase => { if (phase === 'invalid') reject(); status.textContent = `Channel ${phase}; no Session, Permission or Grant.`; },
    received: async (jws, tuple) => {
        try {
            if (preparing) throw Error('Handshake already preparing');
            if (!handshake) {
                preparing = true;
                const proposal = await helloProposal(jws);
                // Verify possession and signed Account/Desk before selecting retained authority.
                const evidence = await security.verifySignature({compact: jws, publicJwk: proposal.gateKey, limits});
                if (evidence.message.account !== tuple.account || evidence.message.desk !== tuple.desk || current.phase !== 'identified') throw Error('Wrong Hello route');
                mountTuple = {gate: evidence.signerKey, account: tuple.account, desk: tuple.desk};
                mounts = mountStorage({validate: relationship => validateRelationship({security, limits, tuple, identity: installation, relationship})});
                retained = await mounts.load(mountTuple);
                handshake = await createHandshake(tuple);
                preparing = false;
            }
            if (handshake.phase === 'idle') {
                const proposal = await handshake.hello(jws, (await helloProposal(jws)).gateKey);
                document.querySelector('#proposal').textContent = `Proposed Gate key: ${JSON.stringify(proposal.gateJwk)}; fingerprint ${proposal.gate}. Key possession only.`;
                if (handshake.mode === 'existing') {
                    current.forward(await handshake.approve());
                    status.textContent = 'Existing Mount verified locally; fresh Challenge sent. No new approval.';
                } else {
                    approval.disabled = false;
                    status.textContent = 'Hello signature verified. Explicit Person approval required.';
                }
                return;
            }
            if (handshake.phase === 'confirm') {
                const evidence = await handshake.confirm(jws);
                status.textContent = `Confirm verified; derived Session ${evidence.session}. Awaiting separate Mount approval.`;
                if (handshake.mode === 'existing') {
                    current.forward(await handshake.publication());
                    showSnapshot();
                    mountStatus.textContent = 'Existing Authorization restored; unchanged Snapshot signed under fresh Session.';
                    status.textContent = `Fresh existing Session ${evidence.session}; unchanged Snapshot sent. No new approval required.`;
                } else mountApproval.disabled = false;
                return;
            }
            if (handshake.phase === 'published') {
                current.forward(await handshake.invocation(jws));
                document.querySelector('#invocation-evidence').textContent = JSON.stringify(handshake.evidence, null, 2);
                status.textContent = 'Authenticated Invocation handled; signed result evidence below.';
                return;
            }
            throw Error('Unexpected handshake message');
        } catch (error) {
            reject();
            status.textContent += ` (${error.code ?? 'INVALID_STATE'})`;
        }

    },
});
async function createHandshake(tuple) {
    return await deskHandshake({security, checkHandshakeContext, limits, identity: installation,
        tuple, relationship: retained, onRevoke: () => mounts.disable(mountTuple),
        onSnapshot: async record => {
            try {await mounts.update(record);}
            catch (error) {
                // A failed update is never successful revocation. Retain the existing
                // fail-closed reconnect barrier wherever storage still permits it.
                try {await mounts.disable(mountTuple);} catch { /* Report the original storage failure. */ }
                throw error;
            }
        },
        applicable: () => !failed && current?.phase === 'identified',
        rules, bounds: deskBounds, sample: documentClock(document, performance)});
}
approval.addEventListener('click', async () => {
    approval.disabled = true;
    try {const compact = await handshake.approve(); current.forward(compact);
        status.textContent = 'Challenge signed and handed to Office; waiting for Confirm.';}
    catch {reject();}
});

mountApproval.addEventListener('click', async () => {
    mountApproval.disabled = true;
    try {
        const facts = await handshake.approveMount();
        document.querySelector('#mount-facts').value = JSON.stringify(facts);
        mountStatus.textContent = 'Copy establishment, authorizationNonce and initialGrants to Gate; explicitly confirm there before sending Acceptance.';
        acceptance.disabled = false;
    } catch {reject();}
});
acceptance.addEventListener('click', async () => {
    acceptance.disabled = true;
    try {current.forward(await handshake.acceptance());
        mountStatus.textContent = 'Acceptance signed and handed to Office. Inspect Gate activation before publication.';
        publication.disabled = false;
    } catch {reject();}
});
publication.addEventListener('click', async () => {
    publication.disabled = true;
    try {
        const compact = await handshake.publication();
        await mounts.create(handshake.relationship());
        current.forward(compact);
        showSnapshot();
        mountStatus.textContent = 'Complete application Snapshot revision 0 signed and handed to Office. Current Grant: call.';
    } catch {reject();}
});

revoke.addEventListener('click', async () => {
    revoke.disabled = true;
    try {
        await handshake.revokeOperation('call');
        showSnapshot();
        mountStatus.textContent = 'call revoked and revision committed locally. Gate synchronization not confirmed.';
        const compact = await handshake.publication();
        current.forward(compact);
        mountStatus.textContent = 'call revoked durably. Complete signed Snapshot handed to Office; Gate acceptance not confirmed.';
    } catch (error) {
        reject();
        mountStatus.textContent = 'Grant reduction or synchronization failed: ' + error.message + '. No successful Gate application claimed.';
    }
});

initialized = true;
if (openingMessage && !failed) {const event = openingMessage; openingMessage = null; current?.accept(event);}
