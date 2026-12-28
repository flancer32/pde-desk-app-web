/// <reference path="./web/browser-modules.d.ts" />
import '@flancer32/pde-desk-api';
declare global {
    interface Window {
        __pdeDeskReady?:(view:'desk'|'trust')=>void;
        __pdeDeskFail?:(kind:string)=>void;
        __pdeDeskOwner?:(state:'verified'|'disconnected',runtimeId?:string)=>void;
    }
    interface Pde_Desk_Web_ProductionHost {startProduction(options:{documents:Map<string,Uint8Array>;resourceCsp?:DeskWebResourceCsp;resourceRoutes?:ReadonlyArray<string>;logPolicyRules?:Record<string,string>;[key:string]:any}):Promise<any>;}
    interface Pde_Desk_Web_DevelopmentHost {startDevelopment(options:{documents:Map<string,Uint8Array>;resourceCsp?:DeskWebResourceCsp;resourceRoutes?:ReadonlyArray<string>;logPolicyRules?:Record<string,string>;[key:string]:any}):Promise<any>;}
}
export interface DeskWebAssets {
    assetUrls(): Map<string,URL>;
    bridgeDocument():Promise<Uint8Array>;
    deliveryAssets(applicationAssets?:Map<string,URL>):Promise<Map<string,{body:Uint8Array|string;type?:string}>>;
    staticSources(sourceFactory:{create(data:object):unknown}):unknown[];
}
export interface DeskWebProductionHost extends Pde_Desk_Web_ProductionHost {}
export interface DeskWebDevelopmentHost extends Pde_Desk_Web_DevelopmentHost {}
export interface DeskWebResourceCsp {
    wasmUnsafeEval?:boolean;
    connectOrigins?:ReadonlyArray<string>;
    connectWebSocketOrigins?:ReadonlyArray<string>;
    sameOriginFrames?:boolean;
}
export interface DeskWebResourceCspSources {script:string;connect:string;connectOrigins:string;frame:string;}
export interface DeskWebCsp {resourceSources(options?:DeskWebResourceCsp):DeskWebResourceCspSources;}
export interface DeskWebPresentation {
    settings?:(input:{container:HTMLElement;document:Document;operations:unknown[];observations:unknown;
    })=>void;
}
export interface DeskWebResourcePresentation {mount:(input:{document:Document;container:HTMLElement})=>void|Promise<void>;}
export interface DeskWebCapabilities {
    readLocalInstallation():DeskWebDashboardReadModel;
    readLocalDiagnostics():Promise<DeskWebDiagnosticsReadModel>;
    mountDiagnostics(input:{container:HTMLElement;document:Document}):{
        ready:Promise<{status:'available'|'empty'|'unavailable';count:number}>;
        refresh:()=>Promise<{status:'available'|'empty'|'unavailable';count:number}>;
    };
    requestOfficeAttachmentApproval(input:{office:string;desk:string;origin:string;publicJwk:JsonWebKey;continuity:string}):Promise<boolean>;
    approveGateKey(input:{publicJwk:JsonWebKey}):Promise<{status:'approved';gate:string}|{status:'cancelled'}>;
    saveLocalPolicy(input:{context:DeskWebPolicyContext;expectedPolicy:string[];operationCodes:string[]}):Promise<
        {status:'saved';operationCodes:readonly string[]}>;
    mountPolicyEditor(input:{container:HTMLElement;document:Document;operationNotes?:Record<string,string>;operationLabels?:Record<string,string>;
        operationGroups?:Record<string,string>;operationEffects?:Record<string,string>;scopeDescription?:string;
        effectsDescription?:string;reviewWarning?:string}):{
        ready:Promise<void>;refresh:()=>Promise<void>;
    };
    getAdminAvailability():{
        trust:{available:boolean;reason:string};policy:{available:boolean;reason:string};
    };
}
export interface DeskWebDiagnosticRecord {
    time:string;component:string;level:'trace'|'debug'|'info'|'warn'|'error'|'fatal';stage:string;outcome:string;
    reason?:string;causeCode?:string;diagnosticId?:string;invocationId?:string;view?:'standalone'|'embedded';errorName?:string;
}
export interface DeskWebDiagnosticsReadModel {
    status:'available'|'empty'|'unavailable';
    scope:'effective-sharedworker-partition';
    retentionMs?:number;maxRecords?:number;
    records:readonly DeskWebDiagnosticRecord[];
}
export interface DeskWebPolicyContext {
    deskId:string;gate:string;account:string;consumer:string;office:string;desk:string;
}
export interface DeskWebDashboardReadModel {
    status:'initializing'|'available'|'initialization-failed'|'another-runtime-owner'|'unavailable';
    source:'browser-runtime'|'runtime-owner-local-snapshot';
    observedAt:string;
    scope?:'standalone'|'office';
    office?:string|null;
    officeOptions?:ReadonlyArray<{office:string;officeDisplayName?:string}>;
    installation?:{id:string;publicKey:{kty:string;crv:string;x:string}|null};
    attachments?:ReadonlyArray<{office:string;desk:string;label:string;officeDisplayName?:string;publicKey:{kty:string;crv:string;x:string}|null}>;
    trustedGates?:ReadonlyArray<{id:string;publicKey:{kty:string;crv:string;x:string}|null}>;
    policies?:{activeEntries:number;removedEntries:number;configuredOperationAssignments:number};
    operationCatalogSource?:'application-adapters';
    operations?:ReadonlyArray<{code:string;description:string;inputSchema:Record<string,unknown>;outputSchema:Record<string,unknown>|null}>;
    observations?:{sessions:'unavailable';consumers:'unavailable';invocations:'unavailable'};
}
declare global {type Pde_Desk_Web_PackageInfo = import('./src/PackageInfo.mjs').default; type Pde_Desk_Web_PackageInfo__Class = typeof import('./src/PackageInfo.mjs').default;}
export {createDeskApplication} from './web/Application.mjs';

declare global {
    type Pde_Desk_Web_ResourceCsp = DeskWebResourceCsp;
    type Pde_Desk_Web_ResourceCspSources = DeskWebResourceCspSources;
    type Pde_Desk_Web_Csp = DeskWebCsp;
    interface Pde_Desk_Web_AssetUrlInventory extends Iterable<[string,URL]> {
        has(path:string):boolean;
        set(path:string,url:URL):this;
    }
    interface Pde_Desk_Web_Assets {
        assetUrls():Pde_Desk_Web_AssetUrlInventory;
        bridgeDocument():Promise<Uint8Array>;
        cacheControl(url:string):string | undefined;
        deliveryAssets(applicationAssets?:Map<string,URL>):Promise<Map<string,{body:Uint8Array|string;type?:string}>>;
        staticSources(sourceFactory:{create(data:object):unknown}):unknown[];
    }
    type Pde_Desk_Web_WireModule = typeof import('@flancer32/pde-wire');
    type Pde_Desk_Web_DeskModule = typeof import('@flancer32/pde-desk-core');
    type Pde_Desk_Web_ApplicationModule = typeof import('./web/Application.mjs');
    type Pde_Desk_Web_ApplicationService = {start:(options:any)=>Promise<any>};
    type Pde_Desk_Web_ResourcePresentation = DeskWebResourcePresentation;
    interface Pde_Desk_Web_ResourceIdentity {
        name:string;
        version?:string;
        entrypoint?:string;
        operations?:ReadonlyArray<unknown>;
        policyPresentation?:{operationLabels?:Record<string,string>;operationGroups?:Record<string,string>;
            operationEffects?:Record<string,string>;operationNotes?:Record<string,string>;scopeDescription?:string;
            effectsDescription?:string;reviewWarning?:string};
    }
    interface Pde_Desk_Web_PagesOptions {
        document:Document;
        container:HTMLElement;
        capabilities:any;
        resource:Pde_Desk_Web_ResourceIdentity;
        officeContext?:any;
        officeContextSelectionChanged?:(hash:string)=>void;
        templateRoot?:HTMLElement;
    }
    interface Pde_Desk_Web_MountPdePages {
        (options:Pde_Desk_Web_PagesOptions):Pde_Desk_Web_Pages;
    }
    interface Pde_Desk_Web_PagesChange {route?:string|null;}
    interface Pde_Desk_Web_Pages {
        render(change?:Pde_Desk_Web_PagesChange):void;
        beforeNavigate(change:Readonly<{from:string|null;to:string|null}>):boolean;
        beforeOfficeContextChange():boolean;
        ready:Promise<unknown>;
        refreshAccess:()=>Promise<void>;
        refreshConnections:()=>Promise<void>;
        refreshActivity:()=>Promise<void>;
        refreshInstallation:()=>Promise<void>;
        refreshOverview:()=>Promise<void>;
        refreshPolicies:()=>Promise<unknown>;
    }
}
