// @ts-check
/** @namespace Pde_Desk_Web_Browser_resourceSettingsMount @description Mounts Resource-owned settings in the Desk presentation. */

/** @typedef {{mounted:boolean;mounting:boolean}} ResourceSettingsMountState */

/**
 * Mount the Resource-owned settings view once per document, allowing retries after a thrown mount.
 * @param {{state:ResourceSettingsMountState;container:HTMLElement;document:Document;settings?:Function;input:Record<string,unknown>;settingsReady?:Function}} options
 * @returns {'mounted'|'failed'|'skipped'}
 */
export function renderResourceSettingsMount({state, container, document, settings, input, settingsReady}) {
    if (state.mounted || state.mounting) return 'skipped';

    state.mounting = true;
    container.replaceChildren();
    /** @type {'mounted'|'failed'} */ let result = 'mounted';
    try {
        settings?.({...input, container, document});
        state.mounted = true;
    } catch (error) {
        result = 'failed';
        container.replaceChildren();
        const message = document.createElement('p');
        message.setAttribute('role', 'alert');
        message.textContent = `Resource settings could not be displayed: ${error instanceof Error ? error.message : String(error)}`;
        container.append(message);
    }

    try {
        settingsReady?.();
    } finally {
        state.mounting = false;
    }
    return result;
}
