// @ts-check
/**
 * @namespace Pde_Desk_Web_Routes
 * @description Shares the canonical common PDE administration routes.
 */
/** Canonical common PDE administration routes. */
/** @type {Record<'overview'|'access'|'connections'|'activity'|'installation',string>} */
export const PDE_ADMIN_ROUTE = Object.freeze({
    overview:'/pde/overview',
    access:'/pde/access',
    connections:'/pde/connections',
    activity:'/pde/activity',
    installation:'/pde/installation',
});

/** @type {readonly string[]} */
export const DESK_ROUTES = Object.freeze(Object.values(PDE_ADMIN_ROUTE));

/** Host-side access to the browser-safe route manifest. */
export default class Routes {
    /** Construct the host-side route provider. */
    constructor() {
        this.deskRoutes=DESK_ROUTES;
    }
}
