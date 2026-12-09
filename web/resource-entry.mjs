// @ts-check

/** Load the Resource presentation without starting or connecting to PDE Runtime. */
try {
    const application = await import('/own/application.mjs');
    const presentation = application.resourcePresentation;
    const container = document.getElementById('resource-app');
    const loading = /** @type {HTMLElement|null} */ (document.getElementById('resource-loading'));
    const failure = /** @type {HTMLElement|null} */ (document.getElementById('resource-loading-failure'));
    if (!container || !loading || typeof presentation?.mount !== 'function') throw Error('Resource presentation is unavailable');
    const lifecycle = application.resourceLifecycle;
    let closed = false;
    if (lifecycle && typeof lifecycle.start === 'function') {
        const handle = await lifecycle.start({view:'standalone'});
        if (handle && typeof handle.close === 'function') window.addEventListener('pagehide', () => {
            if (!closed) {closed = true; handle.close();}
        }, {once:true});
    }
    await presentation.mount({document, container});
    container.hidden = false;
    loading.hidden = true;
} catch (error) {
    const loading = /** @type {HTMLElement|null} */ (document.getElementById('resource-loading'));
    const failure = /** @type {HTMLElement|null} */ (document.getElementById('resource-loading-failure'));
    if (failure) {
        failure.textContent = error instanceof Error ? `The Resource could not start: ${error.message}` : 'The Resource could not start.';
        failure.hidden = false;
    }
    const status = /** @type {HTMLElement|null|undefined} */ (loading?.querySelector('[role="status"]'));
    if (status) status.hidden = true;
}
