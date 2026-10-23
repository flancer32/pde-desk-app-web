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
const overview = {
    installation: document.querySelector('#dashboard-installation'),
    connection: document.querySelector('#dashboard-connection'),
    session: document.querySelector('#dashboard-session'),
    relationship: document.querySelector('#dashboard-relationship'),
    mounts: document.querySelector('#dashboard-mounts'),
    runningCount: document.querySelector('#dashboard-running-count'),
    historyCount: document.querySelector('#dashboard-history-count'),
    historyWindow: document.querySelector('#dashboard-history-window'),
    clearHistory: document.querySelector('#dashboard-clear-history'),
    running: document.querySelector('#dashboard-running'),
    history: document.querySelector('#dashboard-history'),
};
let connectionPhase = 'none', observedMount = null, nextActivity = 0;
let knownMounts = [], mountInventoryStatus = 'loading', inventoryRead = 0;
let historyKey = null, historyStorage = 'volatile';
const running = new Map(), history = [];
const historyAgeMs = 7 * 24 * 60 * 60 * 1000;
const showItems = (target, items, empty) => {
    target.replaceChildren();
    for (const message of items.length ? items : [empty]) {
        const item = document.createElement('li');
        item.textContent = message;
        target.append(item);
    }
};
const showOverview = () => {
    overview.connection.textContent = connectionPhase === 'none' ? 'No active Office connection.' :
        connectionPhase === 'identified' ? 'Office channel identified; no authenticated Desk Session confirmed.' :
            `Office channel: ${connectionPhase}. This alone does not establish Desk authority.`;
    overview.session.textContent = observedMount?.session && connectionPhase === 'identified' ?
        `Authenticated Session with Gate Account ${observedMount.account} in this page.` :
        'No authenticated Session in this page.';
    overview.relationship.textContent = mountInventoryStatus === 'loading' ? 'Loading locally stored Mounts…' :
        mountInventoryStatus === 'unavailable' ? 'Stored Mount inventory is unavailable; no complete relationship list can be shown.' :
            `${knownMounts.length} locally verified Mount${knownMounts.length === 1 ? '' : 's'}. Stored relationships do not establish live connections or Gate acceptance.`;
    overview.mounts.hidden = knownMounts.length === 0;
    showItems(overview.mounts, knownMounts.map(record =>
        `Gate Account ${record.approval.account}; Gate ${record.approval.gate}; Grants ${record.grants.join(', ') || 'none'}; Snapshot revision ${record.snapshot.revision}; ${observedMount?.account === record.approval.account && observedMount?.gate === record.approval.gate && observedMount.session ? 'Session established in this page' : 'no live Session confirmed'}.`),
    mountInventoryStatus === 'ready' ? 'No stored Mount.' : 'Mount inventory unavailable.');
    overview.runningCount.textContent = String(running.size);
    showItems(overview.running, [...running.values()], 'No Operation is running in this page.');
    overview.historyWindow.textContent = historyStorage === 'stored' ?
        'Showing at most 20 local Operation records from the last 7 days. These observations do not prove remote result delivery.' :
        'Persistent activity storage is unavailable. Showing only Operations observed in this page.';
    overview.historyCount.textContent = String(history.length);
    showItems(overview.history, history.map(entry =>
        `${new Date(entry.timeMs).toLocaleString()} · ${entry.operation} · ${entry.outcome} · Invocation ${entry.invocation}`),
    'No recent Operation record is available.');
};
showOverview();

const showSnapshot = () => {
    const record = handshake.relationship();
    document.querySelector('#snapshot-state').textContent = JSON.stringify({authorization: record.approval.authorization,
        revision: record.snapshot.revision, grants: record.grants, snapshot: record.snapshot.snapshot, reconnectable: record.reconnectable}, null, 2);
    revoke.disabled = !record.grants.includes('call');
    observedMount = {account: record.approval.account, gate: record.approval.gate, session: true};
    showOverview();
    void refreshInventory();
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
    overview.installation.textContent = 'Installation unavailable; no Desk authority.';
    throw error;
}
document.querySelector('#desk-uuid').textContent = installation.deskUuid;
overview.installation.textContent = `Browser installation ${installation.deskUuid} is ready.`;
const inventory = mountStorage({validate: record => validateRelationship({security, limits,
    tuple: {account: record.approval.account, desk: installation.deskUuid}, identity: installation,
    relationship: record})});
async function refreshInventory() {
    const read = ++inventoryRead;
    try {
        const records = await inventory.list();
        if (read !== inventoryRead) return;
        knownMounts = records; mountInventoryStatus = 'ready';
    } catch {
        if (read !== inventoryRead) return;
        knownMounts = []; mountInventoryStatus = 'unavailable';
    }
    showOverview();
}
void refreshInventory();
historyKey = `pde-desk-activity:${installation.deskUuid}`;
try {
    const stored = JSON.parse(localStorage.getItem(historyKey) ?? '[]');
    if (!Array.isArray(stored)) throw Error('Invalid activity history');
    const now = Date.now();
    history.push(...stored.filter(entry => entry && Number.isSafeInteger(entry.timeMs) &&
        entry.timeMs <= now && entry.timeMs >= now - historyAgeMs &&
        typeof entry.operation === 'string' && entry.operation.length <= 64 &&
        typeof entry.outcome === 'string' && entry.outcome.length <= 100 &&
        typeof entry.invocation === 'string' && entry.invocation.length <= 128).slice(0, 20));
    historyStorage = 'stored';
} catch {historyStorage = 'volatile';}
showOverview();
const persistHistory = () => {
    if (historyStorage !== 'stored') return;
    try {localStorage.setItem(historyKey, JSON.stringify(history));}
    catch {historyStorage = 'volatile';}
};
overview.clearHistory.addEventListener('click', () => {
    history.length = 0;
    try {localStorage.removeItem(historyKey);}
    catch {historyStorage = 'volatile';}
    showOverview();
});

document.querySelector('#public-key').value = JSON.stringify(installation.publicJwk);
document.querySelector('#fingerprint').textContent = `Current Desk key fingerprint: ${await security.thumbprint({publicJwk: installation.publicJwk})}`;
document.querySelector('#local').textContent = 'Desk-owned non-extractable Ed25519 installation key: stored identity and signature verified.';
status.textContent = failed ? 'Connection unavailable; reload required. No authority.' :
    'Installation ready; no active Office connection. Available Resource operation: Echo call.';
let mounts, mountTuple, retained, preparing = false, gateJwk = null;
let handshake;
const reject = () => {connectionPhase = 'invalid'; if (observedMount) observedMount.session = false; showOverview(); failed = true; if (current?.phase !== 'invalid') current?.invalidate(); handshake?.invalidate(); approval.disabled = true;
    mountApproval.disabled = acceptance.disabled = publication.disabled = revoke.disabled = true;
    status.textContent = 'Handshake rejected; no authority. Explicit reload/action required; no fallback.';};
current = window.parent === window || failed ? null : channel({role: 'desk', qualify, peerOrigin: null, peerWindow: window.parent,
    tuple: {account: null, office: null, desk: installation.deskUuid},
    send: (message, origin) => parent.postMessage(message, origin),
    changed: phase => { connectionPhase = phase; if (phase === 'invalid') reject(); showOverview(); status.textContent = `Channel ${phase}; no Session, Permission or Grant.`; },
    received: async (jws, tuple) => {
        try {
            if (preparing) throw Error('Handshake already preparing');
            if (!handshake) {
                preparing = true;
                const proposal = await helloProposal(jws);
                // Verify possession and signed Account/Desk before selecting retained authority.
                const evidence = await security.verifySignature({compact: jws, publicJwk: proposal.gateKey, limits});
                if (evidence.message.account !== tuple.account || evidence.message.desk !== tuple.desk || current.phase !== 'identified') throw Error('Wrong Hello route');
                gateJwk = proposal.gateKey;
                mountTuple = {gate: evidence.signerKey, account: tuple.account, desk: tuple.desk};
                mounts = mountStorage({validate: relationship => validateRelationship({security, limits, tuple, identity: installation, relationship})});
                retained = await mounts.load(mountTuple);
                if (retained) {observedMount = {account: retained.approval.account, gate: retained.approval.gate, session: false}; showOverview();}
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
                const activity = ++nextActivity;
                running.set(activity, 'Invocation received; Desk is verifying and processing it.');
                showOverview();
                let confirmed = false;
                try {
                    const result = await handshake.invocation(jws);
                    const evidence = handshake.evidence;
                    document.querySelector('#invocation-evidence').textContent = JSON.stringify(evidence, null, 2);
                    let operation = 'Operation code unavailable';
                    try {operation = (await security.verifySignature({compact: jws, publicJwk: gateJwk, limits})).message.operation;}
                    catch { /* Result evidence remains valid; only the display Code is unavailable. */ }
                    history.unshift({timeMs: Date.now(), operation,
                        outcome: evidence.outcome, invocation: evidence.invocationId});
                    if (history.length > 20) history.length = 20;
                    persistHistory();
                    confirmed = true;
                    current.forward(result);
                } catch (error) {
                    if (!confirmed) {
                        history.unshift({timeMs: Date.now(), operation: 'Operation code unavailable',
                            outcome: 'processing failed; execution outcome unconfirmed', invocation: 'unavailable'});
                        if (history.length > 20) history.length = 20;
                        persistHistory();
                    }
                    throw error;
                } finally {running.delete(activity); showOverview();}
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
