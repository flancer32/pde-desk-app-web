/** @param {() => void} handoff @returns {{runtimeReady:()=>void; presentationReady:()=>void; mountComplete:()=>void}} */
export function createReadinessGate(handoff) {
    let runtime=false, presentation=false, mounted=false, complete=false;
    const check=()=>{
        if (!complete && runtime && presentation && mounted) {
            complete=true;
            handoff();
        }
    };
    return Object.freeze({
        runtimeReady(){runtime=true;check();},
        presentationReady(){presentation=true;check();},
        mountComplete(){mounted=true;check();},
    });
}

export const __deps__ = Object.freeze({createReadinessGate:Object.freeze({})});
