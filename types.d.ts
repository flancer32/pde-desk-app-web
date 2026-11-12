import '@flancer32/pde-desk-api';
export interface DeskWebAssets {
    assetUrls(): Map<string,URL>;
    deliveryAssets(applicationAssets?:Map<string,URL>):Promise<Map<string,{body:Uint8Array|string;type?:string}>>;
    staticSources(sourceFactory:{create(data:object):unknown}):unknown[];
}
export interface DeskWebProductionHost {startProduction(options:any):Promise<any>;}
export interface DeskWebDevelopmentHost {startDevelopment(options:any):Promise<any>;}
export interface DeskWebPresentation {
    branding?:{title?:string};
    mount?:(input:{document:Document;container:HTMLElement;routeViews:Record<string,HTMLElement>})=>{
        render:(input:{route:string})=>void;
    };
    settings?:(input:{container:HTMLElement;document:Document;operations:unknown[];observations:unknown;
        commands:unknown[];commandResults:unknown[]})=>void;
}
declare global {type Pde_Desk_Web_PackageInfo = import('./src/PackageInfo.mjs').default; type Pde_Desk_Web_PackageInfo__Class = typeof import('./src/PackageInfo.mjs').default;}
export {createDeskApplication} from './web/Application.mjs';

declare global {
    interface Pde_Desk_Web_AssetUrlInventory extends Iterable<[string,URL]> {
        has(path:string):boolean;
        set(path:string,url:URL):this;
    }
    interface Pde_Desk_Web_Assets {
        assetUrls():Pde_Desk_Web_AssetUrlInventory;
        deliveryAssets(applicationAssets?:Map<string,URL>):Promise<Map<string,{body:Uint8Array|string;type?:string}>>;
        staticSources(sourceFactory:{create(data:object):unknown}):unknown[];
    }
    type Pde_Desk_Web_WireModule = typeof import('@flancer32/pde-wire');
    type Pde_Desk_Web_DeskModule = typeof import('@flancer32/pde-desk-core');
    type Pde_Desk_Web_ApplicationModule = typeof import('./web/Application.mjs');
    type Pde_Desk_Web_ApplicationService = {start:(options:any)=>Promise<any>};
    type Pde_Desk_Web_ResourcePresentation = DeskWebPresentation;
}
