/** @type {Pde_Desk_Api_ResourceAdapter[]} */
export const adapters = /** @type {any} */ (Object.freeze([]));
/** @type {string[]} */
export const defaultExposition = /** @type {any} */ (Object.freeze([]));
export const missingResourceComposition = true;
/** @type {Pde_Desk_Web_ResourcePresentation} */
export const presentation = Object.freeze({
    mount() {
        throw new Error('Missing Resource composition: provide /own/application.mjs.');
    },
});
