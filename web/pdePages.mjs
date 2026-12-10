// @ts-check

/**
 * @namespace Pde_Desk_Web_Browser_pdePages
 * @description Mounts the shared standard PDE browser pages.
 */

/** Mount the common PDE pages using only Desk Web's bounded browser capabilities. */
const ROUTES = Object.freeze([
    ['/pde/about', 'About'],
    ['/pde/dashboard', 'Dashboard'],
    ['/pde/connect', 'Connect'],
    ['/pde/settings', 'Settings'],
    ['/pde/monitor', 'Monitor'],
]);

/** @param {Pde_Desk_Web_PagesOptions} options
 * @returns {Pde_Desk_Web_Pages} */
export function mountPdePages(options) {
    const {document, container, capabilities, resource, officeContext = {scope:'standalone'}, templateRoot} = options;
    if (!document?.createElement || !container?.replaceChildren || !capabilities || typeof resource?.name !== 'string' || !templateRoot)
        throw Error('Invalid common PDE page dependencies');
    for (const name of ['readLocalInstallation', 'mountPolicyEditor', 'mountDiagnostics'])
        if (typeof capabilities[name] !== 'function') throw Error(`Desk capability is unavailable: ${name}`);

    /** @param {string} tag @param {string} [text] @param {Record<string,string>} [attrs]
     * @returns {HTMLElement} */
    const node = (tag, text, attrs = {}) => {
        const element = document.createElement(tag);
        if (text !== undefined) element.textContent = text;
        for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
        return element;
    };
    const root = templateRoot;
    const shell = typeof document.querySelectorAll === 'function' ? document : root;
    const nav = document.querySelector?.('nav[aria-label="Desk pages"]') ?? root.querySelector('nav[aria-label="Desk pages"]');
    let main = root.querySelector('main');
    const views = new Map();
    if (!nav || !main) throw Error('Adapted common PDE template is missing its navigation or main region');
    const menu = /** @type {HTMLDetailsElement|null} */ (nav.closest('details'));
    if (!menu) throw Error('Adapted common PDE navigation is missing its menu');
    nav.addEventListener('click', event => {
        if (/** @type {Element|null} */ (event.target)?.closest('a[href]')) {
            menu.open = false;
            if (event.detail === 0) menu.querySelector('summary')?.focus();
        }
    });
    for (const [route] of ROUTES) {
        const section = /** @type {HTMLElement|null} */ (root.querySelector(`[data-pde-page="${route}"]`));
        if (!section) throw Error(`Adapted common PDE template is missing ${route}`);
        views.set(route, section);
    }
    for (const link of shell.querySelectorAll('[data-resource-entry]')) link.setAttribute('href', resource.entrypoint || '/');
    document.body?.setAttribute('data-desk-context', 'pde');
    container.replaceChildren(root);

    /** @param {HTMLElement} section @param {string} [text] @returns {HTMLElement} */
    const status = (section, text = '') => {
        let output = /** @type {HTMLElement|null} */ (section.querySelector('[data-pde-status]'));
        if (!output) {output = node('p', undefined, {'data-pde-status':'', role:'status', 'aria-live':'polite'}); section.append(output);}
        output.textContent = text;
        return output;
    };
    const about = views.get('/pde/about');
    about.append(node('p', 'PDE is an open framework for connecting applications through independently controlled Operations.'));
    about.append(node('p', `${resource.name} is a Resource application hosted by this Desk.`));
    if (resource.version) about.append(node('p', `Resource version: ${resource.version}`));
    const aboutLinks = node('p');
    for (const [route, label] of [['/pde/dashboard', 'Open Overview'], [resource.entrypoint || '/', `Open ${resource.name}`]]) {
        aboutLinks.append(node('a', label, {href:route}));
        aboutLinks.append(document.createTextNode(' '));
    }
    about.append(aboutLinks);

    const dashboard = views.get('/pde/dashboard');
    const dashboardStatus = status(dashboard, 'Reading the active Desk Runtime…');
    const dashboardDetails = node('dl');
    const dashboardIdentity = node('details');
    const dashboardIdentitySummary = node('summary', 'Inspect installation identifiers and observation source');
    const dashboardIdentityValues = node('dl');
    dashboardIdentity.append(dashboardIdentitySummary, dashboardIdentityValues);
    const operationsHeading = node('h3', 'Local Operation Catalog');
    const operationsList = node('ul');
    dashboard.append(dashboardDetails, dashboardIdentity, operationsHeading, operationsList);

    const connect = views.get('/pde/connect');
    const address = node('p', `Desk address: ${document.defaultView?.location?.origin ?? ''}/`);
    connect.append(address, node('p', 'Add this Desk in your Office to make its Operations available under the Office’s existing authority and Policy.'));
    const connectRelationships = node('ul');
    connect.append(connectRelationships);
    if (officeContext.scope === 'office') {
        status(connect, officeContext.attachment ? `Office context: ${officeContext.attachment.label || officeContext.office}.` : 'The selected Office relationship is unavailable.');
    } else {
        status(connect, 'This view shows relationships available to the active Desk installation.');
    }

    const settings = views.get('/pde/settings');
    const settingsStatus = status(settings, 'Desk administration is loading.');
    const installationDetails = node('dl');
    const installationDisclosure = node('details');
    installationDisclosure.append(node('summary', 'Inspect installation identity and technical details'), installationDetails);
    const policy = node('div', undefined, {class:'pde-settings-policy'});
    let policyMounted = false;
    const gates = node('section'); gates.append(node('h3', 'Trusted Gate identities'));
    const attachments = node('section'); attachments.append(node('h3', 'Office relationships'));
    const trustInput = /** @type {HTMLTextAreaElement} */ (node('textarea', undefined, {'aria-label':'Public Gate key as JSON', rows:'4'}));
    const trustButton = /** @type {HTMLButtonElement} */ (node('button', 'Approve Gate key', {type:'button'}));
    trustButton.disabled = true;
    const trustAvailability = node('p', 'Desk initialization has not completed.', {id:'pde-gate-availability', role:'status'});
    trustButton.setAttribute('aria-describedby', 'pde-gate-availability');
    const trustStatus = node('p', '', {role:'status'});
    const trustSection = node('section'); trustSection.append(node('h3', 'Approve Gate key'), trustInput, trustButton, trustAvailability, trustStatus);
    const resetButton = /** @type {HTMLButtonElement} */ (node('button', 'Reset PDE installation', {type:'button'}));
    resetButton.disabled = true;
    const resetAvailability = node('p', 'Desk initialization has not completed.', {id:'pde-reset-availability', role:'status'});
    resetButton.setAttribute('aria-describedby', 'pde-reset-availability');
    const resetStatus = node('p', '', {role:'status'});
    settings.append(installationDisclosure, policy, gates, attachments, trustSection, resetButton, resetAvailability, resetStatus);

    trustButton.addEventListener('click', async() => {
        try {
            const publicJwk = JSON.parse(trustInput.value);
            const result = await capabilities.approveGateKey({publicJwk});
            trustStatus.textContent = result.status === 'approved' ? 'Gate identity approved by the Desk Runtime Owner.' : 'Gate approval cancelled.';
            await refreshSettings();
        } catch {trustStatus.textContent = 'Gate key approval failed or is unavailable.';}
    });
    resetButton.addEventListener('click', async() => {
        resetButton.disabled = true;
        resetStatus.textContent = 'Closing this Desk installation…';
        try {
            const result=await capabilities.resetDeskInstallation({onBlocked:() => {
                resetStatus.textContent = 'PDE reset is waiting for another tab or Office window using this Desk. Close it to continue.';
            }});
            if(result?.status==='cancelled') {
                resetStatus.textContent='PDE installation reset cancelled. No data was changed.';
                resetButton.disabled=false;
                return;
            }
            if(result?.status!=='reset')throw Error('Desk installation reset was not confirmed');
            resetStatus.textContent = 'PDE installation reset.';
        }
        catch {resetStatus.textContent = 'PDE installation reset failed or is unconfirmed.'; resetButton.disabled = false;}
    });

    const monitor = views.get('/pde/monitor');
    const monitorStatus = status(monitor, 'Reading the active Desk Runtime…');
    const monitorRefresh = /** @type {HTMLButtonElement} */ (node('button', 'Refresh Monitor', {type:'button'}));
    const monitorDetails = node('details');
    const monitorDetailsSummary = node('summary', 'Inspect saved relationships and technical details');
    const monitorRelationships = node('p');
    const monitorInvocations = node('p');
    monitorDetails.append(monitorDetailsSummary, monitorRelationships, monitorInvocations);
    const monitorTechnical = node('details');
    const monitorTechnicalSummary = node('summary', 'Inspect identifiers, Operation catalog and observation source');
    const monitorTechnicalText = node('pre');
    monitorTechnical.append(monitorTechnicalSummary, monitorTechnicalText);
    monitorDetails.append(monitorTechnical);
    monitor.append(monitorRefresh, monitorDetails);
    const diagnosticsStatus = node('p', 'Loading local diagnostics…', {'data-pde-status':'', role:'status', 'aria-live':'polite'});
    const diagnostics = node('div'); monitor.append(diagnosticsStatus, diagnostics);
    let diagnosticsView;
    /** @returns {Promise<void>} */
    const refreshDiagnostics = async() => {
        try {
            diagnosticsView ??= capabilities.mountDiagnostics({container:diagnostics, document});
            const result = await diagnosticsView.refresh();
            diagnosticsStatus.textContent = result.status === 'available' || result.status === 'empty'
                ? `${result.count} local diagnostic records observed.` : 'Local diagnostics are unavailable.';
        } catch {diagnosticsStatus.textContent = 'Local diagnostics are unavailable.';}
    };
    /** @returns {Promise<void>} */
    const refreshMonitor = async() => {
        let snapshot;
        try {snapshot = await capabilities.readLocalInstallation();}
        catch {snapshot = null;}
        const runtimeStates = {
            initializing:'Desk Runtime is initializing in this document.',
            available:'Desk Runtime is available in this Runtime Owner document. This confirms local readiness only; it does not prove an active Office or Gate connection.',
            'initialization-failed':'Desk Runtime initialization failed. Reload this page to retry; a second Runtime was not started.',
            'another-runtime-owner':'Another document owns the Desk Runtime. This document cannot inspect that owner’s local state; return to it to review Monitor information.',
            unavailable:'The local summary is unavailable. Refresh to try reading it again.',
        };
        const runtimeStatus = snapshot?.status;
        monitorStatus.textContent = Object.hasOwn(runtimeStates, runtimeStatus)
            ? runtimeStates[/** @type {keyof typeof runtimeStates} */ (runtimeStatus)]
            : 'The local summary status is unavailable.';
        monitorRelationships.textContent = 'Saved relationship details are unavailable in this document.';
        monitorInvocations.textContent = 'Invocation history is unavailable here. Missing history does not establish that no Operation ran.';
        monitorTechnicalText.textContent = 'Technical details are unavailable.';
        if(snapshot?.source) monitorStatus.textContent += ` Summary source: ${snapshot.source}.`;
        if(snapshot?.observedAt) monitorStatus.textContent += ` Local summary read at: ${snapshot.observedAt}.`;
        if(snapshot?.status === 'available') {
            const attachments=snapshot.attachments ?? [], trustedGates=snapshot.trustedGates ?? [];
            monitorRelationships.textContent = `${attachments.length} Office attachment record${attachments.length===1?'':'s'} and ${trustedGates.length} Gate trust record${trustedGates.length===1?'':'s'} saved locally. Saved records do not confirm live connectivity or Consumer authorization.`;
            monitorTechnicalText.textContent = JSON.stringify({installation:snapshot.installation, attachments,
                trustedGates, policies:snapshot.policies, operations:snapshot.operations,
                observations:snapshot.observations, source:snapshot.source, observedAt:snapshot.observedAt}, null, 2);
        }
        await refreshDiagnostics();
    };
    /** @returns {Promise<void>} */
    const refreshSettings = async() => {
        let snapshot;
        try {snapshot = await capabilities.readLocalInstallation();}
        catch {snapshot = null;}
        const availability = capabilities.getAdminAvailability();
        trustButton.disabled = !availability.trust.available;
        trustAvailability.textContent = availability.trust.reason;
        trustAvailability.hidden = availability.trust.available;
        resetButton.disabled = !availability.policy.available;
        resetAvailability.textContent = availability.policy.reason;
        resetAvailability.hidden = availability.policy.available;
        gates.replaceChildren(node('h3', 'Trusted Gate identities'));
        attachments.replaceChildren(node('h3', 'Office relationships'));
        installationDetails.replaceChildren();
        if (snapshot?.status !== 'available') {
            settingsStatus.textContent = 'Desk installation details are unavailable.';
        } else {
            settingsStatus.textContent = 'Desk installation details are from the active Runtime Owner.';
            installationDetails.append(node('dt', 'Desk installation'), node('dd', snapshot.installation?.id || 'unavailable'));
            if (snapshot.installation?.publicKey?.x)
                installationDetails.append(node('dt', 'Public identity key'), node('dd', snapshot.installation.publicKey.x));
            for (const gate of snapshot.trustedGates ?? []) {
                const row = node('p', `${gate.origin || 'Trusted Gate'} · ${gate.fingerprint || 'identity details available'}`);
                const key = node('details');
                key.append(node('summary', 'Inspect Gate public key'), node('pre', JSON.stringify(gate.publicKey, null, 2) ?? 'Public key unavailable.'));
                const remove = /** @type {HTMLButtonElement} */ (node('button', 'Remove trust', {type:'button'}));
                remove.disabled = !availability.trust.available;
                remove.addEventListener('click', async() => {
                    remove.disabled = true;
                    try {await capabilities.removeGateTrust({gate:gate.id}); await refreshSettings();}
                    catch {remove.disabled = false; settingsStatus.textContent = 'Gate trust removal failed or is unconfirmed.';}
                });
                row.append(' ', key, ' ', remove); gates.append(row);
            }
            for (const attachment of snapshot.attachments ?? []) {
                const row = node('p', `${attachment.label || attachment.origin || 'Office relationship'}`);
                const key = node('details');
                key.append(node('summary', 'Inspect Office public key'), node('pre', JSON.stringify(attachment.publicKey, null, 2) ?? 'Public key unavailable.'));
                const remove = /** @type {HTMLButtonElement} */ (node('button', 'Remove relationship', {type:'button'}));
                remove.disabled = !availability.policy.available;
                remove.addEventListener('click', async() => {
                    remove.disabled = true;
                    try {await capabilities.removeOfficeAttachment(attachment); await refreshSettings();}
                    catch {remove.disabled = false; settingsStatus.textContent = 'Office relationship removal failed or is unconfirmed.';}
                });
                row.append(' ', key, ' ', remove); attachments.append(row);
            }
        }
        if (!policyMounted) {
            try {capabilities.mountPolicyEditor({container:policy, document, ...(resource.policyPresentation ?? {})}); policyMounted = true;}
            catch {policy.replaceChildren(node('p', 'Consumer Policy administration is unavailable.'));}
        }
    };

    /** @param {Pde_Desk_Web_PagesChange} [change]
     * @returns {void} */
    const render = (change = {}) => {
        const {route} = change;
        for (const [path, section] of views) section.hidden = path !== route;
        for (const link of shell.querySelectorAll('[data-desk-route]')) {
            const target = link.getAttribute('data-desk-route');
            if (link.getAttribute('data-desk-section') === 'pde') {
                if (typeof route === 'string' && route.startsWith('/pde/')) link.setAttribute('aria-current', 'location');
                else link.removeAttribute('aria-current');
            } else if (target === route) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        }
        if (route === '/pde/dashboard') void refreshDashboard();
        if (route === '/pde/connect') void refreshConnect();
        if (route === '/pde/settings') void refreshSettings();
        if (route === '/pde/monitor') void refreshMonitor();
    };
    /** @returns {Promise<void>} */
    async function refreshDashboard() {
        dashboardStatus.textContent = 'Reading the active Desk Runtime…';
        dashboardDetails.replaceChildren();
        dashboardIdentityValues.replaceChildren();
        try {
            const snapshot = await capabilities.readLocalInstallation();
            if (snapshot?.status !== 'available') throw Error('unavailable');
            for (const [label, value] of [
                ['Office relationships', String(snapshot.attachments?.length ?? 0)],
                ['Trusted Gate identities', String(snapshot.trustedGates?.length ?? 0)],
                ['Operations', String(snapshot.operations?.length ?? resource.operations?.length ?? 0)],
            ]) {
                dashboardDetails.append(node('dt', label), node('dd', value));
            }
            dashboardIdentityValues.append(node('dt', 'Desk installation ID'), node('dd', snapshot.installation?.id || 'unavailable'),
                node('dt', 'Observed at'), node('dd', snapshot.observedAt || 'unknown'),
                node('dt', 'Observation source'), node('dd', snapshot.source || 'unknown'));
            operationsList.replaceChildren();
            for (const operation of snapshot.operations ?? []) {
                operationsList.append(node('li', `${operation.code}: ${operation.description}`));
            }
            operationsHeading.hidden = operationsList.children.length === 0;
            dashboardStatus.textContent = 'Local installation state is available. Saved relationships do not prove live connectivity or authorization.';
        } catch {operationsList.replaceChildren(); dashboardIdentityValues.replaceChildren(); operationsHeading.hidden = true; dashboardStatus.textContent = 'Desk installation state is unavailable.';}
    }
    /** @returns {Promise<void>} */
    async function refreshConnect() {
        connectRelationships.replaceChildren();
        try {
            const snapshot = await capabilities.readLocalInstallation();
            if (snapshot?.status !== 'available') throw Error('unavailable');
            if (!(snapshot.attachments ?? []).length) {
                connectRelationships.append(node('li', 'No Office relationships are recorded in this Desk installation.'));
            } else {
                for (const attachment of snapshot.attachments) {
                    connectRelationships.append(node('li', `${attachment.label || attachment.origin || 'Office relationship'}`));
                }
            }
        } catch {connectRelationships.append(node('li', 'Office relationship details are unavailable from the active Desk Runtime Owner.'));}
    }
    const ready = Promise.all([refreshDashboard(), refreshConnect()]);
    monitorRefresh.addEventListener('click', refreshMonitor);
    return Object.freeze({render, ready, refreshDashboard, refreshConnect, refreshSettings, refreshDiagnostics});
}

