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
    const {document, container, capabilities, resource, officeContext = {scope:'standalone'}, templateRoot, resourceRoot} = options;
    if (!document?.createElement || !container?.replaceChildren || !capabilities || typeof resource?.name !== 'string')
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
    const root = templateRoot ?? node('div', undefined, {class:'pde-pages'});
    let nav = root.querySelector('nav[aria-label="PDE Desk"]');
    let main = root.querySelector('main');
    const views = new Map();
    if (!templateRoot) {
        const heading = node('h1', resource.name);
        nav = node('nav', undefined, {'aria-label':'PDE Desk'});
        main = node('main');
        root.append(heading, nav, main);
        for (const [route, label] of ROUTES) {
            nav.append(node('a', label, {href:route, 'data-desk-route':route}));
            const section = node('section', undefined, {'aria-labelledby':`pde-${label.toLowerCase()}-heading`});
            section.append(node('h2', label, {id:`pde-${label.toLowerCase()}-heading`}));
            section.hidden = true;
            section.setAttribute('data-pde-page', route);
            views.set(route, section);
            main.append(section);
        }
    } else {
        if (!nav || !main) throw Error('Adapted common PDE template is missing its navigation or main region');
        for (const [route] of ROUTES) {
            const section = /** @type {HTMLElement|null} */ (root.querySelector(`[data-pde-page="${route}"]`));
            if (!section) throw Error(`Adapted common PDE template is missing ${route}`);
            views.set(route, section);
        }
    }
    container.replaceChildren(root, ...(resourceRoot ? [resourceRoot] : []));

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
    for (const route of ['/pde/dashboard', '/']) {
        const label = route === '/' ? `Open ${resource.name}` : 'Open Dashboard';
        aboutLinks.append(node('a', label, {href:route}));
        aboutLinks.append(document.createTextNode(' '));
    }
    about.append(aboutLinks);

    const dashboard = views.get('/pde/dashboard');
    const dashboardStatus = status(dashboard, 'Reading the active Desk Runtime…');
    const dashboardDetails = node('dl');
    const operationsHeading = node('h3', 'Local Operation Catalog');
    const operationsList = node('ul');
    dashboard.append(dashboardDetails, operationsHeading, operationsList);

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
    const policy = node('div', undefined, {class:'pde-settings-policy'});
    let policyMounted = false;
    const gates = node('section'); gates.append(node('h3', 'Trusted Gate identities'));
    const attachments = node('section'); attachments.append(node('h3', 'Office relationships'));
    const trustInput = /** @type {HTMLTextAreaElement} */ (node('textarea', undefined, {'aria-label':'Public Gate key as JSON', rows:'4'}));
    const trustButton = /** @type {HTMLButtonElement} */ (node('button', 'Approve Gate key', {type:'button'}));
    const trustStatus = node('p', '', {role:'status'});
    const trustSection = node('section'); trustSection.append(node('h3', 'Approve Gate key'), trustInput, trustButton, trustStatus);
    const resetButton = /** @type {HTMLButtonElement} */ (node('button', 'Reset PDE installation', {type:'button'}));
    const resetStatus = node('p', '', {role:'status'});
    settings.append(installationDetails, policy, gates, attachments, trustSection, resetButton, resetStatus);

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
        resetStatus.textContent = 'Resetting PDE installation…';
        try {await capabilities.resetDeskInstallation(); resetStatus.textContent = 'PDE installation reset.';}
        catch {resetStatus.textContent = 'PDE installation reset failed or is unconfirmed.'; resetButton.disabled = false;}
    });

    const monitor = views.get('/pde/monitor');
    const monitorStatus = status(monitor, 'Loading local diagnostics…');
    const diagnostics = node('div'); monitor.append(diagnostics);
    let diagnosticsView;
    /** @returns {Promise<void>} */
    const refreshDiagnostics = async() => {
        try {
            diagnosticsView ??= capabilities.mountDiagnostics({container:diagnostics, document});
            const result = await diagnosticsView.refresh();
            monitorStatus.textContent = result.status === 'available' || result.status === 'empty'
                ? `${result.count} local diagnostic records observed.` : 'Local diagnostics are unavailable.';
        } catch {monitorStatus.textContent = 'Local diagnostics are unavailable.';}
    };
    /** @returns {Promise<void>} */
    const refreshSettings = async() => {
        let snapshot;
        try {snapshot = await capabilities.readLocalInstallation();}
        catch {snapshot = null;}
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
                const row = node('p', `${gate.origin || 'Gate'} · ${gate.fingerprint || gate.id}`);
                const remove = /** @type {HTMLButtonElement} */ (node('button', 'Remove trust', {type:'button'}));
                remove.addEventListener('click', async() => {
                    remove.disabled = true;
                    try {await capabilities.removeGateTrust({gate:gate.id}); await refreshSettings();}
                    catch {remove.disabled = false; settingsStatus.textContent = 'Gate trust removal failed or is unconfirmed.';}
                });
                row.append(' ', remove); gates.append(row);
            }
            for (const attachment of snapshot.attachments ?? []) {
                const row = node('p', `${attachment.label || attachment.office} · ${attachment.origin || 'origin unavailable'}`);
                const remove = /** @type {HTMLButtonElement} */ (node('button', 'Remove relationship', {type:'button'}));
                remove.addEventListener('click', async() => {
                    remove.disabled = true;
                    try {await capabilities.removeOfficeAttachment(attachment); await refreshSettings();}
                    catch {remove.disabled = false; settingsStatus.textContent = 'Office relationship removal failed or is unconfirmed.';}
                });
                row.append(' ', remove); attachments.append(row);
            }
        }
        if (!policyMounted) {
            try {capabilities.mountPolicyEditor({container:policy, document}); policyMounted = true;}
            catch {policy.replaceChildren(node('p', 'Consumer Policy administration is unavailable.'));}
        }
    };

    /** @param {Pde_Desk_Web_PagesChange} [change]
     * @returns {void} */
    const render = (change = {}) => {
        const {route} = change;
        for (const [path, section] of views) section.hidden = path !== route;
        if (resourceRoot) resourceRoot.hidden = route !== null;
        if (route === '/pde/dashboard') void refreshDashboard();
        if (route === '/pde/connect') void refreshConnect();
        if (route === '/pde/settings') void refreshSettings();
        if (route === '/pde/monitor') void refreshDiagnostics();
    };
    /** @returns {Promise<void>} */
    async function refreshDashboard() {
        dashboardStatus.textContent = 'Reading the active Desk Runtime…';
        dashboardDetails.replaceChildren();
        try {
            const snapshot = await capabilities.readLocalInstallation();
            if (snapshot?.status !== 'available') throw Error('unavailable');
            for (const [label, value] of [
                ['Desk installation', snapshot.installation?.id || 'unavailable'],
                ['Office relationships', String(snapshot.attachments?.length ?? 0)],
                ['Trusted Gate identities', String(snapshot.trustedGates?.length ?? 0)],
                ['Operations', String(snapshot.operations?.length ?? resource.operations?.length ?? 0)],
            ]) {
                dashboardDetails.append(node('dt', label), node('dd', value));
            }
            operationsList.replaceChildren();
            for (const operation of snapshot.operations ?? []) {
                operationsList.append(node('li', `${operation.code}: ${operation.description}`));
            }
            operationsHeading.hidden = operationsList.children.length === 0;
            dashboardStatus.textContent = `Local Desk state observed at ${snapshot.observedAt || 'an unknown time'}.`;
        } catch {operationsList.replaceChildren(); operationsHeading.hidden = true; dashboardStatus.textContent = 'Desk installation state is unavailable.';}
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
                    connectRelationships.append(node('li', `${attachment.label || attachment.office} · ${attachment.origin || 'origin unavailable'}`));
                }
            }
        } catch {connectRelationships.append(node('li', 'Office relationship details are unavailable from the active Desk Runtime Owner.'));}
    }
    const ready = Promise.all([refreshDashboard(), refreshConnect()]);
    return Object.freeze({render, ready, refreshDashboard, refreshConnect, refreshSettings, refreshDiagnostics});
}

