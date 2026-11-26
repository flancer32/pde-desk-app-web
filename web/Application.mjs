/** Browser composition owns persistence and channel capabilities; Core owns all PDE decisions. */
const garageGateOrigin='https://garage.gate.pde.network';

/** Convert only the verified Garage-local slice of historical Desk state. @param {any} state @param {any} identity */
function migrateStoredState(state,identity) {
    if (state===null||state===undefined) return {state,changed:false};
    if (state.version===4) return {state,changed:false};
    if (state.version!==3) throw Error('Unsupported Desk state version');
    if (state.deskId!==identity?.deskId||!Array.isArray(state.attachments)||!Array.isArray(state.gates)||
        !Array.isArray(state.accesses)) throw Error('Invalid legacy Desk state');
    const gateOrigins=state.gateOrigins===undefined?[]:state.gateOrigins;
    if (!Array.isArray(gateOrigins)) throw Error('Invalid legacy Desk Gate origins');
    if (state.accesses.length) {
        const garageGates=gateOrigins.filter((/** @type {any} */ mapping)=>mapping?.origin===garageGateOrigin)
            .map((/** @type {any} */ mapping)=>mapping.gate);
        if (garageGates.length!==1) throw Error('Cannot identify legacy Desk Access scope');
        if (state.accesses.some((/** @type {any} */ access)=>!garageGates.includes(access?.gate)))
            throw Error('Desk state contains Access outside Garage scope');
    }
    const migrated={version:4,deskId:state.deskId,
        ...(state.attachmentRevision===undefined?{}:{attachmentRevision:state.attachmentRevision}),
        attachments:structuredClone(state.attachments),gates:structuredClone(state.gates),
        gateOrigins:structuredClone(gateOrigins),consumers:[]};
    return {state:migrated,changed:true};
}
/** @param {any} deps */
export function createDeskApplication({openInstallation, installOfficeBridge,logger}) {
    /** Acquire the installation lock before reading or creating its IndexedDB record. @param {any} lockManager @returns {Promise<any>} */
    async function acquireOwner(lockManager) {
        if (!lockManager || typeof lockManager.request!=='function') throw Error('Desk installation ownership unavailable');
        /** @type {(value:boolean)=>void} */ let settle=()=>{};
        /** @type {(reason:unknown)=>void} */ let rejectAcquired=()=>{};
        /** @type {()=>void} */ let releaseHeld=()=>{};
        const acquired=new Promise((resolve,reject)=>{settle=resolve;rejectAcquired=reject;});
        const request=lockManager.request('pde-desk-v3:installation',{mode:'exclusive',ifAvailable:true},async (/** @type {any} */ lock)=>{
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
        announceAvailability = true,logger}) {
        const owner=await acquireOwner(lockManager);
        /** @type {any} */ let installation;
        /** @type {any} */ let bridge;
        try {
            installation = storage ?? await openInstallation({wire});
            const migration=migrateStoredState(installation.state,installation.identity);
            const desk = createDesk({wire})({identity: installation.identity, adapters, defaultExposition,logger,
                state:migration.state,save:(/** @type {any} */ state)=>installation.save(state),allowArguments});
            if (migration.changed) await installation.save(desk.snapshot());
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
