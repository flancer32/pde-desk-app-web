import {qualify} from './browser-codec.mjs';
import {adapters, presentation as resourcePresentation} from './application.mjs';
import {channel} from './channel.mjs';
import {initializeIdentity} from './identity.mjs';
import * as rules from './browser-security.mjs';
import {documentClock, deskBounds} from './clock.mjs';
import {security, checkHandshakeContext, limits} from './browser-security.mjs';
import {deskHandshake} from './session.mjs';
import {validateRelationship} from './desk-core.mjs';
import {mountStorage} from './mounts.mjs';
import {helloProposal} from './browser-security.mjs';
import {createDeskRouter} from './router.mjs';
import {createPresentationReceiver, isPresentationEnvelope} from './presentation.mjs';
import deploymentConfig from './desk-config.mjs';
const presentationDocumentToken = (() => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
})();
function echoLog(event, details = {}) {
    const safe = {};
    if (typeof details.phase === 'string' && /^[a-z][a-z0-9_-]{0,31}$/.test(details.phase)) safe.phase = details.phase;
    if (typeof details.mode === 'string' && ['existing','new'].includes(details.mode)) safe.mode = details.mode;
    if (typeof details.result === 'string' && ['found','not_found','unavailable'].includes(details.result)) safe.result = details.result;
    if (typeof details.category === 'string' && /^[A-Z][A-Z0-9_]{0,39}$/.test(details.category)) safe.category = details.category;
    if (Number.isSafeInteger(details.count) && details.count >= 0 && details.count <= 1024) safe.count = details.count;
    if (typeof details.acceptancePersisted === 'boolean') safe.acceptancePersisted = details.acceptancePersisted;
    console.info('[PDE Echo]', JSON.stringify({time:new Date().toISOString(),event,...safe}));
}
const operationList = document.querySelector('#dashboard-operation-list');
const availableOperations = adapters.flatMap(adapter => adapter.operations);
const operationCodes = [...new Set(availableOperations.map(operation => operation.code))];
document.querySelector('#dashboard-operation-count').textContent = String(operationCodes.length);
for (const code of operationCodes) {
    const operation = availableOperations.find(item => item.code === code);
    const suppliedDescription = operation?.definition?.document?.description;
    const description = typeof suppliedDescription === 'string' ? suppliedDescription.trim() : '';
    const item = document.createElement('div');
    item.className = 'dashboard-operation';
    item.dataset.operation = code;
    item.dataset.grant = 'idle';
    item.setAttribute('aria-label', `${code}${description ? `: ${description}` : ''}; locally available, no active Grant`);
    const lamp = document.createElement('span');
    lamp.className = 'operation-lamp';
    lamp.setAttribute('aria-hidden', 'true');
    const name = document.createElement('strong');
    name.textContent = code;
    const state = document.createElement('small');
    state.textContent = 'LOCAL';
    item.append(lamp, name, state);
    if (description) {
        const summary = document.createElement('span');
        summary.className = 'dashboard-operation-description';
        summary.textContent = description;
        item.append(summary);
    }
    operationList.append(item);
}
const status = document.querySelector('#status');
const approval = document.querySelector('#approve');
const rejectApproval = document.createElement('button');
rejectApproval.type = 'button';
rejectApproval.textContent = 'Reject connection';
rejectApproval.hidden = true;
approval.after(rejectApproval);
const publication = document.querySelector('#publish');
const mountStatus = document.querySelector('#mount-status');
const revoke = document.querySelector('#revoke-call');
const overview = {
    installation: document.querySelector('#dashboard-installation'),
    connection: document.querySelector('#dashboard-connection'),
    connectionMetric: document.querySelector('#dashboard-connection-metric'),
    session: document.querySelector('#dashboard-session'),
    sessionMetric: document.querySelector('#dashboard-session-metric'),
    relationship: document.querySelector('#dashboard-relationship'),
    mounts: document.querySelector('#dashboard-mounts'),
    mountCount: document.querySelector('#dashboard-mount-count'),
    mountMetric: document.querySelector('#dashboard-mount-metric'),
    runningSection: document.querySelector('#dashboard-running-section'),
    runningCount: document.querySelector('#dashboard-running-count'),
    historyCount: document.querySelector('#dashboard-history-count'),
    historyEmpty: document.querySelector('#dashboard-history-empty'),
    historyWindow: document.querySelector('#dashboard-history-window'),
    clearHistory: document.querySelector('#dashboard-clear-history'),
    running: document.querySelector('#dashboard-running'),
    historyChart: document.querySelector('#dashboard-history-chart'),
    history: document.querySelector('#dashboard-history'),
};
let connectionPhase = 'none', observedMount = null, nextActivity = 0;
let knownMounts = [], mountInventoryStatus = 'loading', inventoryRead = 0;
let historyKey = null, historyStorage = 'volatile';
const running = new Map(), history = [];
const resourceOperations = adapters.flatMap(adapter => adapter.operations.map(operation => Object.freeze({
    code:operation.code, definition:operation.definition.document,
})));
const resourceContext = target => {
    const observations = Object.freeze({source:'Desk-local verified Invocation result observations',
        observedAt:new Date().toISOString(),window:'Local history; up to 20 results from the last 7 days',
        certainty:'Only results observed by this Desk document are included',
        entries:Object.freeze(history.map(entry => Object.freeze({time:new Date(entry.timeMs).toISOString(),
            operation:entry.operation,outcome:entry.outcome}))) });
    return Object.freeze({container:target,document,operations:Object.freeze(resourceOperations),observations,
        commands:Object.freeze([]),commandResults:Object.freeze([])});
};
const renderResourceExtension = (name, targetSelector, panelSelector = null) => {
    const target = document.querySelector(targetSelector), panel = panelSelector ? document.querySelector(panelSelector) : null;
    if (!target) return;
    target.replaceChildren();
    const render = resourcePresentation?.[name];
    if (typeof render !== 'function') {if (panel) panel.hidden = true; return;}
    render(resourceContext(target));
    if (panel) panel.hidden = false;
};
const renderResourceContribution = route => {
    const name = ({'/dashboard':'dashboard','/monitor':'monitor','/settings':'settings','/about':'about'})[route];
    if (name) renderResourceExtension(name,`#resource-${name}`);
    if (route === '/dashboard') {
        renderResourceExtension('instructions','#resource-instructions','#resource-instructions-panel');
    }
};
const branding = resourcePresentation?.branding;
if (branding && typeof branding.title === 'string') document.querySelector('#desk-title').textContent = branding.title;
if (branding && typeof branding.theme === 'string' && /^[a-z0-9_-]{1,32}$/i.test(branding.theme))
    document.documentElement.dataset.deskTheme = branding.theme;
if (branding && typeof branding.avatar === 'string') {
    try {const avatar = new URL(branding.avatar, location.origin);
        if (avatar.origin === location.origin && avatar.pathname === branding.avatar && /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.webp$/.test(avatar.pathname)) {
            const image = document.querySelector('#desk-avatar'); image.src = avatar.pathname; image.hidden = false;
        }
    } catch {}
}
const routeViews = [...document.querySelectorAll('[data-route-view]')];
const renderRoute = ({route}) => {
    for (const view of routeViews) view.hidden = view.dataset.routeView !== route;
    for (const link of document.querySelectorAll('a[data-desk-route]')) {
        if (link.dataset.deskRoute === route) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
    renderResourceContribution(route);
};
const router = createDeskRouter({windowObject:window, documentObject:document, changed:renderRoute});
router.start();
const historyAgeMs = 7 * 24 * 60 * 60 * 1000;
const showItems = (target, items, empty) => {
    target.replaceChildren();
    for (const message of items.length ? items : empty ? [empty] : []) {
        const item = document.createElement('li');
        item.textContent = message;
        target.append(item);
    }
};
let parentOrigin = null, presentationReceiver = null, channelNonce = null;
const trustedOfficeOrigins = Array.isArray(deploymentConfig?.trustedOfficeOrigins) ? deploymentConfig.trustedOfficeOrigins :
    typeof deploymentConfig?.officeOrigin === 'string' ? [deploymentConfig.officeOrigin] : [];
const trustedEmbedding = () => window.parent === window || parentOrigin !== null && trustedOfficeOrigins.includes(parentOrigin);
const renderMountSettings = () => {
    const list = document.querySelector('#settings-mounts');
    list.replaceChildren();
    if (!trustedEmbedding()) return;
    for (const record of knownMounts) {
        const item = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = `Gate ${record.approval.gate} · Account ${record.approval.account} · Grants ${record.grants.join(', ') || 'none'} `;
        const button = document.createElement('button');
        button.type = 'button'; button.textContent = 'Remove Mount';
        button.setAttribute('aria-label', `Remove Mount for Gate ${record.approval.gate}, Account ${record.approval.account}`);
        button.addEventListener('click', () => {void removeMount(record, button);});
        item.append(label, button); list.append(item);
    }
};
const showOverview = () => {
    const connected = connectionPhase === 'identified';
    const session = connected && observedMount?.session;
    overview.connection.textContent = connected ? 'Linked' : connectionPhase === 'none' ? 'Offline' : connectionPhase === 'invalid' ? 'Error' : connectionPhase;
    overview.connectionMetric.dataset.state = connected ? 'active' : connectionPhase === 'invalid' ? 'error' : 'idle';
    overview.session.textContent = session ? 'Active' : 'None';
    overview.sessionMetric.dataset.state = session ? 'active' : 'idle';
    overview.sessionMetric.title = session && trustedEmbedding() ? `Gate Account ${observedMount.account}` :
        session ? 'Active authenticated Session' : 'No authenticated Session in this page';
    overview.mountCount.textContent = !trustedEmbedding() ? 'unavailable' : mountInventoryStatus === 'ready' ? String(knownMounts.length) : mountInventoryStatus === 'loading' ? '…' : '!';
    overview.mountMetric.dataset.state = mountInventoryStatus === 'unavailable' ? 'error' : trustedEmbedding() && knownMounts.length ? 'active' : 'idle';
    overview.relationship.textContent = !trustedEmbedding() ? 'Mount details unavailable in this embedding.' : mountInventoryStatus === 'loading' ? 'Loading…' :
        mountInventoryStatus === 'unavailable' ? 'Inventory unavailable' :
            knownMounts.length ? 'Stored locally · Current Gate confirmation not checked from this page' : 'No saved Mount';
    overview.mounts.hidden = !trustedEmbedding() || knownMounts.length === 0;
    showItems(overview.mounts, trustedEmbedding() ? knownMounts.map(record =>
        `${observedMount?.account === record.approval.account && observedMount?.gate === record.approval.gate && observedMount.session ? '●' : '○'} ${record.approval.account} · ${record.grants.join(', ') || 'no grants'} · ${record.snapshot ? `rev ${record.snapshot.revision}` : 'Snapshot pending'}`) : [], '');
    overview.runningCount.textContent = String(running.size);
    overview.runningSection.hidden = running.size === 0;
    showItems(overview.running, [...running.values()], '');
    overview.historyWindow.textContent = historyStorage === 'stored' ?
        'Local · 7 days · 20 max · delivery unconfirmed' : 'This page only · storage unavailable';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daily = Array.from({length: 7}, (_, index) => {
        const start = today.getTime() - (6 - index) * 86400000;
        return history.filter(entry => entry.timeMs >= start && entry.timeMs < start + 86400000).length;
    });
    const peak = Math.max(1, ...daily);
    overview.historyChart.replaceChildren(...daily.map((count, index) => {
        const bar = document.createElement('span');
        bar.className = 'dashboard-history-bar';
        bar.style.height = `${Math.max(3, count / peak * 100)}%`;
        bar.dataset.active = count ? 'true' : 'false';
        bar.title = `${6 - index} days ago: ${count} observed operations`;
        return bar;
    }));
    overview.historyChart.setAttribute('aria-label', `Observed activity, oldest to newest: ${daily.join(', ')} operations per day`);
    overview.historyCount.textContent = String(history.length);
    overview.historyEmpty.hidden = history.length !== 0;
    overview.clearHistory.hidden = history.length === 0;
    showItems(overview.history, history.map(entry =>
        `${new Date(entry.timeMs).toLocaleString()} · ${entry.operation} · ${entry.outcome}`), '');
    document.querySelector('#monitor-channel').textContent = connectionPhase;
    document.querySelector('#monitor-session').textContent = session ? 'Active' : 'No active Session';
    document.querySelector('#monitor-mounts').textContent = !trustedEmbedding() ? 'Protected Mount details unavailable in this embedding' : mountInventoryStatus === 'ready' ?
        `${knownMounts.length} local record(s); Gate status not checked` : mountInventoryStatus;
    document.querySelector('#monitor-invocations').textContent = String(running.size);
    showItems(document.querySelector('#monitor-history'), history.slice(0, 20).map(entry =>
        `${new Date(entry.timeMs).toLocaleString()} · ${entry.operation} · ${entry.outcome}`), 'No locally observed results');
    renderResourceContribution(router.state.route);
    renderMountSettings();
    document.querySelector('#settings-availability').textContent = trustedEmbedding() ?
        'Owner-provided settings and approval actions are available in this configured embedding.' :
        'Sensitive settings and approval actions are unavailable in this embedding. Open the Desk directly at its HTTPS origin.';
    const approvalAllowed = trustedEmbedding();
    approval.hidden = !approvalAllowed;
    rejectApproval.hidden = !approvalAllowed || rejectApproval.hidden;
    document.querySelector('#mount-approve').hidden = !approvalAllowed;
    document.querySelector('#acceptance').hidden = !approvalAllowed;
    publication.hidden = !approvalAllowed;
    revoke.hidden = !approvalAllowed;
};
showOverview();

const showSnapshot = () => {
    const record = handshake.relationship();
    document.querySelector('#snapshot-state').textContent = trustedEmbedding() ? JSON.stringify({authorization: record.approval.authorization,
        revision: record.snapshot.revision, grants: record.grants, snapshot: record.snapshot.snapshot, reconnectable: record.reconnectable}, null, 2) :
        'Protected Mount settings are unavailable in this embedding.';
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
    if (isPresentationEnvelope(event.data)) {
        if (event.origin === parentOrigin) presentationReceiver?.accept(event);
        return;
    }
    if (!initialized) {
        try {
            const origin = new URL(event.origin);
            if (origin.origin !== event.origin || !(origin.protocol === 'https:' ||
                origin.protocol === 'http:' && ['127.0.0.1', '127.0.0.2'].includes(origin.hostname))) return;
            if (typeof event.data !== 'string' || event.data.length > 131072 ||
                qualify(event.data).kind !== 'channel.hello' || openingMessage) throw Error('Invalid initial readiness');
            openingMessage = event; parentOrigin = event.origin; channelNonce = qualify(event.data).channel;
        } catch {failed = true; status.textContent = 'Readiness rejected; reload required. No authority.';}
        return;
    }
    const opening = current?.phase === 'opening';
    if (current?.accept(event) && opening) {
        parentOrigin = event.origin;
        channelNonce = qualify(event.data).channel;
    }
});
window.addEventListener('pagehide', () => {echoLog('desk.page_closed'); failed = true; presentationReceiver?.close(); router.close(); current?.invalidate();});
let installation;
try {installation = await initializeIdentity();}
catch (error) {
    echoLog('installation.unavailable', {category:error?.code ?? 'identity_unavailable'});
    status.textContent = 'Desk installation unavailable: ' + error.message + '. No temporary identity or authority.';
    overview.installation.textContent = 'Installation unavailable; no Desk authority.';
    throw error;
}
document.querySelector('#desk-uuid').textContent = installation.deskUuid;
echoLog('installation.ready');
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
        echoLog('mounts.local_inventory.loaded', {count:records.length});
    } catch {
        if (read !== inventoryRead) return;
        knownMounts = []; mountInventoryStatus = 'unavailable';
        echoLog('mounts.local_inventory.unavailable');
    }
    showOverview();
}
async function removeMount(record, button) {
    if (!trustedEmbedding() || !knownMounts.includes(record)) return;
    if (!window.confirm(`Remove this Desk connection to Gate ${record.approval.gate}, Account ${record.approval.account}? Its local Grants will be removed. The Gate record may remain. Already started work may not be cancelled.`)) return;
    button.disabled = true;
    const result = document.querySelector('#settings-mount-result');
    const selected = record.approval;
    if (mountTuple && mountTuple.gate === selected.gate && mountTuple.account === selected.account && mountTuple.desk === selected.desk) {
        reject();
    }
    try {
        await inventory.remove(record);
        result.textContent = 'Mount and Grants removed from this Desk. Gate-side removal is not confirmed; remove the Gate record separately.';
        await refreshInventory();
    } catch {
        result.textContent = 'Mount removal failed or the record changed. Refresh and try again; Gate status is unknown.';
        await refreshInventory();
    }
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
let mounts, mountTuple, retained, preparing = false, gateJwk = null, acceptancePersisted = false;
let handshake;
const reject = () => {connectionPhase = 'invalid'; if (observedMount) observedMount.session = false; showOverview(); failed = true; if (current?.phase !== 'invalid') current?.invalidate(); handshake?.invalidate(); approval.disabled = true;
    rejectApproval.hidden = true;
    publication.disabled = revoke.disabled = true;
    status.textContent = 'Handshake rejected; no authority. Explicit reload/action required; no fallback.';};
current = window.parent === window || failed ? null : channel({role: 'desk', qualify, peerOrigin: null, peerWindow: window.parent,
    tuple: {account: null, office: null, desk: installation.deskUuid},
    publicJwk: installation.publicJwk,
    send: (message, origin) => parent.postMessage(message, origin),
    changed: phase => {
        connectionPhase = phase;
        echoLog('office_channel.phase', {phase});
        if (phase === 'invalid') reject();
        if (phase === 'identified' && !presentationReceiver && channelNonce && parentOrigin) {
            presentationReceiver = createPresentationReceiver({channel:channelNonce, peerOrigin:parentOrigin,
                peerWindow:window.parent, documentToken:presentationDocumentToken, router,
                send:(bytes, targetOrigin) => window.parent.postMessage(bytes, targetOrigin),
                changed:event => echoLog('presentation.' + event.type)});
        }
        if (phase === 'invalid') {presentationReceiver?.close(); presentationReceiver = null;}
        showOverview(); status.textContent = `Channel ${phase}; no Session, Permission or Grant.`;
    },
    received: async (jws, tuple) => {
        try {
            if (preparing) {
                echoLog('session.authentication.busy');
                return;
            }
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
                echoLog('mount.local_relationship.checked', {result:retained ? 'found' : 'not_found'});
                acceptancePersisted = false;
                if (retained) {observedMount = {account: retained.approval.account, gate: retained.approval.gate, session: false}; showOverview();}
                handshake = await createHandshake(tuple);
                preparing = false;
            }
            if (handshake.phase === 'idle') {
                const proposal = await handshake.hello(jws, (await helloProposal(jws)).gateKey);
                echoLog('gate.hello.verified', {mode:handshake.mode});
                const proposalView = document.querySelector('#proposal');
                proposalView.textContent = trustedEmbedding() ?
                    `Gate origin: ${parentOrigin}; Gate fingerprint: ${proposal.gate}; Account: ${tuple.account}; Echo Desk: ${installation.deskUuid}; initial Grants: call. The proposed key is untrusted until you approve it.` :
                    'A Gate connection proposal is available, but this embedding is not authorized to display or collect sensitive approval.';
                if (handshake.mode === 'existing') {
                    current.forward(await handshake.approve());
                    echoLog('mount.existing_relationship.challenge_sent');
                    status.textContent = 'Existing Mount verified locally; fresh Challenge sent. No new approval.';
                } else {
                    approval.hidden = rejectApproval.hidden = !trustedEmbedding();
                    approval.disabled = !trustedEmbedding();
                    echoLog('person.approval.required');
                    status.textContent = 'Hello signature verified. Explicit Person approval required.';
                }
                return;
            }
            if (handshake.phase === 'confirm') {
                const evidence = await handshake.confirm(jws);
                echoLog('gate.confirm.verified');
                status.textContent = `Confirm verified; derived Session ${evidence.session}.`;
                if (handshake.mode === 'existing') {
                    current.forward(await handshake.publication());
                    showSnapshot();
                    mountStatus.textContent = 'Existing Authorization restored; unchanged Snapshot signed under fresh Session.';
                    status.textContent = `Fresh existing Session ${evidence.session}; unchanged Snapshot sent. No new approval required.`;
                } else {
                    const facts = await handshake.approveMount();
                    document.querySelector('#mount-facts').value = trustedEmbedding() ? JSON.stringify(facts) : 'Protected Mount approval facts are unavailable in this embedding.';
                    const compact = await handshake.acceptance();
                    current.forward(compact);
                    echoLog('trust.acceptance.persisted_and_handed_off');
                    echoLog('gate.confirmation.not_checked_from_echo');
                    const initialSnapshot = await handshake.publication();
                    await mounts.update(handshake.relationship());
                    current.forward(initialSnapshot);
                    showSnapshot();
                    mountStatus.textContent = 'Trust Acceptance and initial Snapshot handed to Office. Gate confirmation pending.';
                    status.textContent = 'Desk relationship stored. Waiting for independent Gate confirmation.';
                    void refreshInventory();
                }
                return;
            }
            if (handshake.phase === 'published' || handshake.phase === 'invalid') {
                // The kind is only a dispatch hint. The retained Gate key and
                // existing relationship are verified by the new handshake.
                let renewal = null;
                try {renewal = await helloProposal(jws);} catch { /* Ordinary Invocation. */ }
                if (renewal) {
                    if (preparing || running.size || renewal.mode !== 'existing') {
                        status.textContent = 'Session authentication is unavailable while an Invocation is active.';
                        return;
                    }
                    preparing = true;
                    try {
                        const relationship = await mounts.load(mountTuple);
                        if (!relationship) throw Error('Retained relationship unavailable');
                        retained = relationship;
                        const next = await createHandshake(tuple);
                        await next.hello(jws, renewal.gateKey);
                        const challenge = await next.approve();
                        handshake = next;
                        current.forward(challenge);
                        status.textContent = 'Existing relationship verified; waiting for Session confirmation.';
                    } catch (error) {
                        echoLog('session.authentication.failed', {category:error?.code ?? 'session_rejected'});
                        status.textContent = 'Session authentication failed; the Desk remains available.';
                    } finally {preparing = false;}
                    return;
                }
                if (preparing) {echoLog('session.authentication.busy'); return;}
                const activity = ++nextActivity;
                running.set(activity, 'Invocation · verifying / processing');
                showOverview();
                let confirmed = false;
                try {
                    const result = await handshake.invocation(jws);
                    const evidence = handshake.evidence;
                    document.querySelector('#invocation-evidence').textContent = trustedEmbedding() ? JSON.stringify(evidence, null, 2) :
                        'Detailed Invocation evidence is unavailable in this embedding.';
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
                    echoLog('invocation.failed', {category:error?.code ?? 'processing_failed',
                        stage:confirmed ? 'result_delivery' : 'processing'});
                    status.textContent = confirmed ?
                        'Invocation result could not be delivered; the local outcome remains available.' :
                        'Invocation processing failed; its execution outcome is unconfirmed.';
                    return;
                } finally {running.delete(activity); showOverview();}
                status.textContent = 'Authenticated Invocation handled; signed result evidence below.';
                return;
            }
            throw Error('Unexpected handshake message');
        } catch (error) {
            echoLog('handshake.failed', {category:error?.code ?? 'handshake_rejected',acceptancePersisted});
            reject();
            status.textContent = acceptancePersisted ?
                'Desk Mount is stored locally, but Gate confirmation is missing. Do not retry automatically; check Gate status before a new attempt.' :
                `Handshake rejected before Desk acceptance (${error.code ?? 'INVALID_STATE'}).`;
            if (acceptancePersisted) {mountStatus.textContent = 'Local Mount persisted; Gate acceptance unconfirmed.'; void refreshInventory();}
        }

    },
});
async function createHandshake(tuple) {
    return await deskHandshake({security, checkHandshakeContext, limits, identity: installation,
        tuple, relationship: retained, onRevoke: () => mounts.disable(mountTuple),
        onAcceptance: async record => {
            await mounts.create(record); acceptancePersisted = true;
            echoLog('mount.local_relationship.persisted');
        },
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
    if (!trustedEmbedding()) {status.textContent = 'Approval unavailable: this embedding origin is not configured as trusted.'; return;}
    approval.disabled = true;
    rejectApproval.hidden = true;
    try {const compact = await handshake.approve();
        echoLog('person.approval.accepted');
        current.forward(compact);
        echoLog('challenge.signed_and_handed_off');
        status.textContent = 'Challenge signed and handed to Office; waiting for Confirm.';}
    catch {reject();}
});
rejectApproval.addEventListener('click', () => {
    if (!trustedEmbedding()) return;
    echoLog('person.approval.rejected');
    reject();
    status.textContent = 'Connection rejected by this Person. No Mount approval or Trust Acceptance was sent.';
});

publication.addEventListener('click', async () => {
    if (!trustedEmbedding()) return;
    publication.disabled = true;
    try {
        const compact = await handshake.publication();
        await mounts.update(handshake.relationship());
        current.forward(compact);
        showSnapshot();
        mountStatus.textContent = 'Complete application Snapshot revision 0 signed and handed to Office. Current Grant: call.';
    } catch {reject();}
});

revoke.addEventListener('click', async () => {
    if (!trustedEmbedding()) return;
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
