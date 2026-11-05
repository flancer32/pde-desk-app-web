/** Browser composition owns persistence and channel capabilities; Core owns all PDE decisions. */
export async function createDeskApplication({wire, createDesk, openInstallation, installOfficeBridge, adapters, defaultExposition = [], allowArguments,
    storage, windowObject = window, trustedOfficeOrigins = [], approveAttachment, announceAvailability = true}) {
    const installation = storage ?? await openInstallation({wire});
    const desk = createDesk({wire})({identity: installation.identity, adapters, defaultExposition,
        state: installation.state, save: state => installation.save(state), allowArguments});
    const bridge = installOfficeBridge({desk, identity:installation.identity, windowObject, trustedOfficeOrigins,
        approveAttachment, announceAvailability});
    return Object.freeze({desk, announceAvailability:bridge.announceAvailability,
        close() {bridge.close(); installation.close?.();}});
}
export const __deps__ = Object.freeze({createDeskApplication:Object.freeze({
    openInstallation:'Pde_Desk_Web_Browser_Storage__openInstallation',
    installOfficeBridge:'Pde_Desk_Web_Browser_Attachment__installOfficeBridge',
})});
