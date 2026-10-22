import {qualify} from './browser-codec.mjs';
import {channel} from './channel.mjs';
import {localIdentity, initializeIdentity} from './identity.mjs';
import * as rules from './browser-security.mjs';
import {documentClock, deskBounds} from './clock.mjs';
import {security, checkHandshakeContext, limits} from './browser-security.mjs';
import {deskHandshake} from './session.mjs';
import {validateRelationship} from './desk-core.mjs';
import {mountStorage} from './mounts.mjs';
import configuration from './desk-config.mjs';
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
let current = null, initialized = false, openingMessage = null;
// Module top-level awaits do not delay the iframe load event. Retain only the
// initial message from the configured Office until installation/Core are ready.
window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== configuration.officeOrigin) return;
    if (!initialized) {openingMessage ??= event; return;}
    current.accept(event);
});
let installation;
try {installation = await initializeIdentity();}
catch (error) {
    status.textContent = 'Desk installation unavailable: ' + error.message + '. No temporary identity or authority.';
    throw error;
}
const config = {...configuration, desk: installation.deskUuid};
document.querySelector('#desk-uuid').textContent = installation.deskUuid;
const tuple = {account: config.account, office: config.office, desk: config.desk};
const mountTuple = {gate: await security.thumbprint({publicJwk: config.gateJwk}), account: config.account, desk: config.desk};
const mounts = mountStorage({validate: relationship => validateRelationship({security, limits, tuple, identity: installation, relationship})});
let retained;
try {retained = await mounts.load(mountTuple);}
catch (error) {status.textContent = 'Desk Mount storage rejected: ' + error.message; throw error;}
let handshake;
const reject = () => {handshake?.invalidate(); approval.disabled = true;
    mountApproval.disabled = acceptance.disabled = publication.disabled = revoke.disabled = true;
    status.textContent = 'Handshake rejected; no authority. Explicit reload/action required; no fallback.';};
current = channel({role: 'desk', qualify, peerOrigin: config.officeOrigin, peerWindow: parent, tuple: config,
    send: (message, origin) => parent.postMessage(message, origin),
    changed: phase => { if (phase === 'invalid') reject(); status.textContent = `Channel ${phase}; no Session, Permission or Grant.`; },
    received: async jws => {
        try {
            if (!handshake) throw Error('Key not ready');
            if (handshake.phase === 'idle') {
                const proposal = await handshake.hello(jws, config.gateJwk);
                document.querySelector('#proposal').textContent = `Proposed Gate key: ${JSON.stringify(proposal.gateJwk)}; fingerprint ${proposal.gate}. Key possession only.`;
                if (handshake.mode === 'existing') {
                    current.forward(await handshake.approve());
                    status.textContent = 'Existing Mount verified locally; fresh Challenge sent. No new approval.';
                } else {
                    approval.disabled = false;
                    status.textContent = 'Hello signature verified. Explicit development approval required.';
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
window.addEventListener('pagehide', () => {current.invalidate(); handshake?.invalidate();});
handshake = await deskHandshake({security, checkHandshakeContext, limits, identity: installation,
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
    applicable: () => current.phase === 'identified',
    rules, bounds: deskBounds, sample: documentClock(document, performance)});
if (retained) mountStatus.textContent = 'Stored established Mount loaded. Awaiting explicit Office Reconnect; no active Session.';
document.querySelector('#public-key').value = JSON.stringify(handshake.publicJwk);
document.querySelector('#fingerprint').textContent = `Current Desk key fingerprint: ${handshake.thumbprint}`;
approval.addEventListener('click', async () => {
    approval.disabled = true;
    try {const compact = await handshake.approve(); current.forward(compact);
        status.textContent = 'Challenge signed and handed to Office; waiting for Confirm.';}
    catch {reject();}
});

const identity = await localIdentity();
if (!identity.verified || identity.privateExtractable) throw Error('Local test failed');
document.querySelector('#local').textContent = 'Desk-owned non-extractable Ed25519 key: local signature verified.';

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
if (openingMessage) {const event = openingMessage; openingMessage = null; current.accept(event);}
