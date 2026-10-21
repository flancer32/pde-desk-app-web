import {qualify} from './browser-codec.mjs';
import {channel} from './channel.mjs';
import {localIdentity, initializeIdentity} from './identity.mjs';
import * as rules from './browser-security.mjs';
import {documentClock, deskBounds} from './clock.mjs';
import {security, checkHandshakeContext, limits} from './browser-security.mjs';
import {deskHandshake} from './session.mjs';
import configuration from './desk-config.mjs';
const status = document.querySelector('#status');
const approval = document.querySelector('#approve');
const mountApproval = document.querySelector('#mount-approve');
const acceptance = document.querySelector('#acceptance');
const publication = document.querySelector('#publish');
const mountStatus = document.querySelector('#mount-status');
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
let handshake;
const reject = () => {handshake?.invalidate(); approval.disabled = true;
    mountApproval.disabled = acceptance.disabled = publication.disabled = true;
    status.textContent = 'Handshake rejected; reload and explicitly select the new Desk key. No authority.';};
current = channel({role: 'desk', qualify, peerOrigin: config.officeOrigin, peerWindow: parent, tuple: config,
    send: (message, origin) => parent.postMessage(message, origin),
    changed: phase => { if (phase === 'invalid') reject(); status.textContent = `Channel ${phase}; no Session, Permission or Grant.`; },
    received: async jws => {
        try {
            if (!handshake) throw Error('Key not ready');
            if (handshake.phase === 'idle') {
                const proposal = await handshake.hello(jws, config.gateJwk);
                document.querySelector('#proposal').textContent = `Proposed Gate key: ${JSON.stringify(proposal.gateJwk)}; fingerprint ${proposal.gate}. Key possession only.`;
                approval.disabled = false;
                status.textContent = 'Hello signature verified. Explicit development approval required.';
                return;
            }
            if (handshake.phase === 'confirm') {
                const evidence = await handshake.confirm(jws);
                status.textContent = `Confirm verified; derived Session ${evidence.session}. Awaiting separate Mount approval.`;
                mountApproval.disabled = false;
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
    tuple: {account: config.account, office: config.office, desk: config.desk},
    applicable: () => current.phase === 'identified',
    rules, bounds: deskBounds, sample: documentClock(document, performance)});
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
    try {current.forward(await handshake.publication());
        mountStatus.textContent = 'Complete application Snapshot revision 0 signed and handed to Office. Current Grant: call.';
    } catch {reject();}
});

initialized = true;
if (openingMessage) {const event = openingMessage; openingMessage = null; current.accept(event);}
