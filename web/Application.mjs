import {openInstallation} from './storage.mjs';
import {installOfficeBridge} from './attachment.mjs';

/** Browser composition owns persistence and channel capabilities; Core owns all PDE decisions. */
export async function createDeskApplication({wire, createDesk, adapters, defaultExposition = [], allowArguments,
    storage, windowObject = window, trustedOfficeOrigins = [], approveAttachment, announceAvailability = true}) {
    const installation = storage ?? await openInstallation({wire});
    const desk = createDesk({wire, identity: installation.identity, adapters, defaultExposition,
        state: installation.state, save: state => installation.save(state), allowArguments});
    const bridge = installOfficeBridge({desk, identity:installation.identity, windowObject, trustedOfficeOrigins,
        approveAttachment, announceAvailability});
    return Object.freeze({desk, announceAvailability:bridge.announceAvailability,
        close() {bridge.close(); installation.close?.();}});
}
