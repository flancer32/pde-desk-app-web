// @ts-check

/**
 * @namespace Pde_Desk_Web_Browser_deskComponents
 * @description Composes the browser components used by the Desk document root.
 */

/** @param {any} deps */
export function createDeskComponents({createDeskCapabilities,createDashboardReader,getAdminAvailability,
    mountPolicyEditorView,mountDeskDiagnostics,renderResourceSettingsMount,resolveOfficeContext,
    connectDeskRuntime,setDiagnosticRelay,mountPdePages,createDeskRouter,logProvider}) {
    return Object.freeze({
        /** @param {any} options */
        createCapabilities(options) {
            return createDeskCapabilities({createDashboardReader,getAdminAvailability,mountPolicyEditorView,
                mountDeskDiagnostics,renderResourceSettingsMount,resolveOfficeContext,...options});
        },
        /** @param {any} options */
        connectRuntime(options) {
            return connectDeskRuntime({setDiagnosticRelay,...options});
        },
        resolveOfficeContext,
        mountPdePages,
        createDeskRouter,
        logProvider,
    });
}

export const __deps__ = Object.freeze({createDeskComponents:Object.freeze({
    createDeskCapabilities:'Pde_Desk_Web_Browser_capabilities__createDeskCapabilities',
    createDashboardReader:'Pde_Desk_Web_Browser_dashboard__createDashboardReader',
    getAdminAvailability:'Pde_Desk_Web_Browser_adminAvailability__getAdminAvailability',
    mountPolicyEditorView:'Pde_Desk_Web_Browser_policyEditor__mountPolicyEditor',
    mountDeskDiagnostics:'Pde_Desk_Web_Browser_diagnosticsView__mountDeskDiagnostics',
    renderResourceSettingsMount:'Pde_Desk_Web_Browser_resourceSettingsMount__renderResourceSettingsMount',
    resolveOfficeContext:'Pde_Desk_Web_Browser_officeContext__resolveOfficeContext',
    connectDeskRuntime:'Pde_Desk_Web_Browser_runtimeClient__connectDeskRuntime',
    setDiagnosticRelay:'Pde_Desk_Web_Browser_diagnostics__setDiagnosticRelay',
    mountPdePages:'Pde_Desk_Web_Browser_pdePages__mountPdePages',
    createDeskRouter:'Pde_Desk_Web_Browser_router__createDeskRouter',
    logProvider:'TeqFw_Log_Provider$',
})});
