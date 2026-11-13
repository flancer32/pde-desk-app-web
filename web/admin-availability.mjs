/** @typedef {'initializing'|'available'|'initialization-failed'|'another-runtime-owner'|'unavailable'} AdminLifecycle */
/** @typedef {{available:boolean;reason:string}} AdminActionAvailability */
/** @typedef {{trust:AdminActionAvailability;policy:AdminActionAvailability;reset:AdminActionAvailability}} AdminAvailability */
/** @typedef {{lifecycle:AdminLifecycle;actionsReady:boolean;standalone:boolean;presentationEligible:boolean}} AdminAvailabilityInput */
/** @param {AdminAvailabilityInput} state @returns {AdminAvailability} */
export function getAdminAvailability({lifecycle, actionsReady, standalone, presentationEligible}) {
    if (lifecycle !== 'available' || !actionsReady) {
        const reason = lifecycle === 'initialization-failed'
            ? 'Desk initialization failed; administrative actions are unavailable.'
            : lifecycle === 'another-runtime-owner'
                ? 'Open this Desk directly to administer its local state.'
                : 'Desk initialization has not completed.';
        return {trust:{available:false, reason}, policy:{available:false, reason}, reset:{available:false, reason}};
    }

    return {
        trust:standalone
            ? {available:true, reason:''}
            : {available:false, reason:'Open this Desk directly to approve Gate trust.'},
        policy:standalone
            ? {available:true, reason:''}
            : {available:false, reason:'Open this Desk directly to administer local Policies.'},
        reset:!standalone && presentationEligible
            ? {available:true, reason:''}
            : {available:false, reason:'Available only when this Desk is presented through an eligible Office channel.'},
    };
}
