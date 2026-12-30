// @ts-check
import {DESK_ROUTES,PDE_ADMIN_ROUTE} from '../src/Routes.mjs';
import {mountPdeOverviewPage} from './pdeOverviewPage.mjs';
import {mountPdeAccessPage} from './pdeAccessPage.mjs';
import {mountPdeConnectionsPage} from './pdeConnectionsPage.mjs';
import {mountPdeActivityPage} from './pdeActivityPage.mjs';
import {mountPdeInstallationPage} from './pdeInstallationPage.mjs';
import {mountOfficeSelector} from './pdePageView.mjs';

/** Mount the route shell and delegate page behavior to its owning view. */
/** @param {Pde_Desk_Web_PagesOptions} options @returns {Pde_Desk_Web_Pages} */
export function mountPdePages({document,container,capabilities,resource,templateRoot,officeContextSelectionChanged}) {
    if(!document?.createElement||!container?.replaceChildren||!capabilities||typeof resource?.name!=='string'||!templateRoot)
        throw Error('Invalid common PDE page dependencies');
    for(const name of ['readLocalInstallation','mountPolicyEditor','mountDiagnostics'])
        if(typeof capabilities[name]!=='function')throw Error(`Desk capability is unavailable: ${name}`);
    const root=templateRoot;
    const nav=document.querySelector?.('nav[aria-label="Desk pages"]')??root.querySelector('nav[aria-label="Desk pages"]');
    if(!nav||!root.querySelector('main'))throw Error('Adapted common PDE template is missing its navigation or main region');
    /** @type {Map<string,HTMLElement>} */ const views=new Map();
    for(const route of DESK_ROUTES){
        const section=root.querySelector(`[data-pde-page="${route}"]`);
        if(!section)throw Error(`Adapted common PDE template is missing ${route}`);
        views.set(route,/** @type {HTMLElement} */ (section));
    }
    /** @param {string} route */
    const view=route=>{const section=views.get(route);if(!section)throw Error(`Adapted common PDE template is missing ${route}`);return section;};
    applyResourceNavigation(document,resource);
    document.body?.setAttribute('data-desk-context','pde');container.replaceChildren(root);

    const overview=mountPdeOverviewPage({document,section:view(PDE_ADMIN_ROUTE.overview),capabilities,resource,officeContextSelectionChanged});
    const access=mountPdeAccessPage({document,section:view(PDE_ADMIN_ROUTE.access),capabilities,resource,officeContextSelectionChanged});
    const connections=mountPdeConnectionsPage({document,section:view(PDE_ADMIN_ROUTE.connections),capabilities,officeContextSelectionChanged});
    const activity=mountPdeActivityPage({document,section:view(PDE_ADMIN_ROUTE.activity),capabilities,officeContextSelectionChanged});
    const installation=mountPdeInstallationPage({document,section:view(PDE_ADMIN_ROUTE.installation),capabilities,officeContextSelectionChanged});
    const refreshers=new Map([[PDE_ADMIN_ROUTE.overview,overview.refresh],[PDE_ADMIN_ROUTE.access,access.refresh],[PDE_ADMIN_ROUTE.connections,connections.refresh],
        [PDE_ADMIN_ROUTE.activity,activity.refresh],[PDE_ADMIN_ROUTE.installation,installation.refresh]]);
    let activeRoute=null;
    const officeSelector=mountOfficeSelector({document,container:root.querySelector('main'),capabilities,officeContextSelectionChanged,
        onSelectionChange:()=>{if(activeRoute)refreshers.get(activeRoute)?.();},beforeSelectionChange:access.prepareTargetChange});
    /** @param {{route?:string|null}} [change] */
    const render=({route}={})=>{
        activeRoute=typeof route==='string'?route:null;
        for(const [path,section] of views)section.hidden=path!==route;
        for(const link of document.querySelectorAll('[data-desk-route]')){
            const target=link.getAttribute('data-desk-route');
            if(target===route)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
        }
        if(typeof route==='string')refreshers.get(route)?.();
        void officeSelector.refresh();
    };
    /** @param {{from:string|null;to:string|null}} transition */
    const beforeNavigate=({from,to})=>from!==PDE_ADMIN_ROUTE.access||to===PDE_ADMIN_ROUTE.access||access.prepareTargetChange();
    return Object.freeze({render,beforeNavigate,beforeOfficeContextChange:access.prepareTargetChange,
        ready:Promise.resolve(),refreshAccess:access.refresh,refreshConnections:connections.refresh,
        refreshActivity:activity.refresh,refreshInstallation:installation.refresh,refreshOverview:overview.refresh,refreshPolicies:access.refreshPolicies});
}

/** Preserve an application-provided Resource navigation fragment across PDE mounting. */
/** @param {{querySelectorAll:(selector:string)=>Iterable<{setAttribute:(name:string,value:string)=>void}>}} root @param {{entrypoint?:string;navigationEntryPoint?:string}} resource */
export function applyResourceNavigation(root,resource) {
    const entrypoint=resource.navigationEntryPoint||resource.entrypoint||'/';
    for(const link of root.querySelectorAll('[data-resource-entry]'))link.setAttribute('href',entrypoint);
}

export const __deps__=Object.freeze({mountPdePages:Object.freeze({})});
