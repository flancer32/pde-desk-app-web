/** Browser composition owns persistence and channel capabilities; Core owns all PDE decisions. */
/** @param {any} deps */
export function createDeskApplication({openInstallation, deleteInstallation, installOfficeBridge,verifyGateDeskTrustEvidence,logger, dispatchOperation, onStateChanged}) {
    /** Acquire the installation lock before reading or creating its IndexedDB record. @param {any} lockManager @returns {Promise<any>} */
    async function acquireOwner(lockManager) {
        if (!lockManager || typeof lockManager.request!=='function') throw Error('Desk installation ownership unavailable');
        /** @type {(value:boolean)=>void} */ let settle=()=>{};
        /** @type {(reason:unknown)=>void} */ let rejectAcquired=()=>{};
        /** @type {()=>void} */ let releaseHeld=()=>{};
        const acquired=new Promise((resolve,reject)=>{settle=resolve;rejectAcquired=reject;});
        const request=lockManager.request('pde-desk:installation',{mode:'exclusive',ifAvailable:true},async (/** @type {any} */ lock)=>{
            if (!lock) {settle(false);return;}
            /** @type {Promise<void>} */ const held=new Promise(resolve=>{releaseHeld=()=>resolve();});settle(true);await held;
        });
        request.catch(rejectAcquired);
        if (!await acquired) {
            await request;
            throw Object.assign(Error('Desk installation is already open in another owner'), {code:'DESK_ALREADY_RUNNING'});
        }
        let released=false;
        return Object.freeze({release(){if(!released){released=true;releaseHeld();}return request;}});
    }
    /** @param {any} options */
    return async function create({wire, createDesk, adapters, defaultExposition = [], allowArguments,
            storage, windowObject = window, lockManager=windowObject.navigator?.locks, trustedOfficeOrigins = [], approveAttachment,
        dispatchOperation:dispatch = dispatchOperation,
        onStateChanged:stateChanged = onStateChanged,
        onBindingOpen = () => {}, onBindingClose = () => {},
        logger}) {
        const owner=await acquireOwner(lockManager);
        /** @type {any} */ let installation;
        /** @type {any} */ let bridge;
        try {
            installation = storage ?? await openInstallation({wire});
            const desk = createDesk({wire})({identity: installation.identity, adapters, defaultExposition,logger,
                state:installation.state,historyMode:installation.historyMode,
                save:async(/** @type {any} */ state)=>{await installation.save(state);stateChanged?.(state);},allowArguments,
                ...(dispatch ? {dispatchOperation:dispatch} : {})});
            bridge = installOfficeBridge({verifyGateDeskTrustEvidence,desk, identity:installation.identity, wire, windowObject, trustedOfficeOrigins,
                approveAttachment,onBindingOpen,onBindingClose});
            let closed = false, resetStarted = false;
            const close = () => {if (closed) return; closed = true; bridge.close();installation.close?.();void owner.release();};
            return Object.freeze({desk,
                close,
                /** @param {any} [options] */
                async resetDeskInstallation(options) {
                    if (resetStarted || closed) throw Error('Desk installation reset is already in progress');
                    resetStarted=true;closed=true;bridge.close();installation.close?.();
                    await deleteInstallation(options);
                    await owner.release();
                }});
        } catch(error) {
            try {bridge?.close();} finally {try {installation?.close?.();} finally {await owner.release();}}
            throw error;
        }
    };
}
export const __deps__ = Object.freeze({createDeskApplication:Object.freeze({
    openInstallation:'Pde_Desk_Web_Browser_storage__openInstallation',
    deleteInstallation:'Pde_Desk_Web_Browser_storage__deleteInstallation',
    installOfficeBridge:'Pde_Desk_Web_Browser_attachment__installOfficeBridge',
    verifyGateDeskTrustEvidence:'Pde_Desk_Web_Browser_gateTrust__verifyGateDeskTrustEvidence',
})});
