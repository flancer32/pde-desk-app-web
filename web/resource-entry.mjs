// @ts-check
import {createDocumentLifecycle} from './document-lifecycle.mjs';

/** Load the Resource presentation without starting or connecting to PDE Runtime. */
try {
    const lifecycle = createDocumentLifecycle(window,{onBfcacheRestore:() => window.location.reload()});
    const application = await import('/own/application.mjs');
    const presentation = application.resourcePresentation;
    const container = document.getElementById('resource-app');
    const loading = /** @type {HTMLElement|null} */ (document.getElementById('resource-loading'));
    const failure = /** @type {HTMLElement|null} */ (document.getElementById('resource-loading-failure'));
    if (!container || !loading || typeof presentation?.mount !== 'function') throw Error('Resource presentation is unavailable');
    const resourceLifecycle = application.resourceLifecycle;
    if (resourceLifecycle && typeof resourceLifecycle.start === 'function')
        await lifecycle.acquire(() => resourceLifecycle.start({view:'standalone'}));
    if (!lifecycle.retired) {
        await lifecycle.acquire(() => presentation.mount({document, container}));
        if (!lifecycle.retired) {
            container.hidden = false;
            loading.hidden = true;
        }
    }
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
