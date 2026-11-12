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

/**
 * @param {{trust:HTMLButtonElement;policy:HTMLButtonElement;reset:HTMLButtonElement;trustReason:HTMLElement;policyReason:HTMLElement;resetReason:HTMLElement}} controls
 * @param {AdminAvailability} availability
 */
export function applyAdminAvailability(controls, availability) {
    controls.trust.disabled = !availability.trust.available;
    controls.trustReason.textContent = availability.trust.reason;
    controls.trustReason.hidden = availability.trust.available;
    controls.policy.disabled = !availability.policy.available;
    controls.policyReason.textContent = availability.policy.reason;
    controls.policyReason.hidden = availability.policy.available;
    controls.reset.disabled = !availability.reset.available;
    controls.resetReason.textContent = availability.reset.reason;
    controls.resetReason.hidden = availability.reset.available;
}
