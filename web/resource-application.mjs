/** @type {Pde_Desk_Api_ResourceAdapter[]} */
export const adapters = Object.freeze([]);
export const defaultExposition = Object.freeze([]);
export const missingResourceComposition = true;
/** @type {Pde_Desk_Web_ResourcePresentation} */
export const presentation = Object.freeze({
    mount() {
        throw new Error('Missing Resource composition: provide /resource-application.mjs.');
    },
});
