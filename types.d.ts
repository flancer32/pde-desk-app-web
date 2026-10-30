import '@flancer32/pde-desk-api';
declare global {type Pde_Desk_Web_PackageInfo = import('./src/PackageInfo.mjs').default; type Pde_Desk_Web_PackageInfo__Class = typeof import('./src/PackageInfo.mjs').default;}
export {createDeskApplication} from './web/application.mjs';

declare global {
    type Pde_Desk_Web_WireModule = typeof import('@flancer32/pde-wire');
    type Pde_Desk_Web_DeskModule = typeof import('@flancer32/pde-desk-core');
    type Pde_Desk_Web_ApplicationModule = typeof import('./web/application.mjs');
    type Pde_Desk_Web_ApplicationService = {start:(options:any)=>Promise<any>};
}
