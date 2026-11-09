/** Browser composition owns persistence and channel capabilities; Core owns all PDE decisions. */
export function createDeskApplication({openInstallation, installOfficeBridge}) {
    /** Acquire the installation lock before reading or creating its IndexedDB record. @param {any} lockManager @returns {Promise<any>} */
    async function acquireOwner(lockManager) {
        if (!lockManager || typeof lockManager.request!=='function') throw Error('Desk installation ownership unavailable');
        let settle,rejectAcquired,releaseHeld;
        const acquired=new Promise((resolve,reject)=>{settle=resolve;rejectAcquired=reject;});
        const request=lockManager.request('pde-desk-v3:installation',{mode:'exclusive',ifAvailable:true},async lock=>{
            if (!lock) {settle(false);return;}
            const held=new Promise(resolve=>{releaseHeld=resolve;});settle(true);await held;
        });
        request.catch(rejectAcquired);
        if (!await acquired) {await request;throw Error('Desk installation is already open in another owner');}
        let released=false;
        return Object.freeze({release(){if(!released){released=true;releaseHeld();}return request;}});
    }
    return async function create({wire, createDesk, adapters, defaultExposition = [], allowArguments,
        storage, windowObject = window, lockManager=windowObject.navigator?.locks, trustedOfficeOrigins = [], approveAttachment,
        announceAvailability = true}) {
        const owner=await acquireOwner(lockManager);
        let installation,bridge;
        try {
            installation = storage ?? await openInstallation({wire});
            const desk = createDesk({wire})({identity: installation.identity, adapters, defaultExposition,
                state: installation.state, save: state => installation.save(state), allowArguments});
            bridge = installOfficeBridge({desk, identity:installation.identity, wire, windowObject, trustedOfficeOrigins,
                approveAttachment, announceAvailability});
            return Object.freeze({desk, announceAvailability:bridge.announceAvailability,
                close() {bridge.close();installation.close?.();void owner.release();}});
        } catch(error) {
            try {bridge?.close();} finally {try {installation?.close?.();} finally {await owner.release();}}
            throw error;
        }
    };
}
export const __deps__ = Object.freeze({createDeskApplication:Object.freeze({
    openInstallation:'Pde_Desk_Web_Browser_storage__openInstallation',
    installOfficeBridge:'Pde_Desk_Web_Browser_attachment__installOfficeBridge',
})});
