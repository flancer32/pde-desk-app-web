export type DeskRoute = '/pde/connect' | '/pde/monitor' | '/pde/settings' | '/pde/dashboard' | '/pde/about';
export type RouteSnapshot = Readonly<{route:DeskRoute|null; revision:number}>;
export declare const DESK_ROUTES:readonly DeskRoute[];
export declare function createDeskRouter(options?:Readonly<{
    windowObject?:Window;
    documentObject?:Document;
    changed?:(event:RouteSnapshot & {source:string})=>void;
}>):Readonly<{
    start():RouteSnapshot;
    navigate(route:DeskRoute):Promise<Readonly<{status:string; code?:string; route:DeskRoute|null; revision:number}>>;
    subscribe(listener:(snapshot:RouteSnapshot, source:string)=>void):()=>boolean;
    readonly state:RouteSnapshot;
    close():void;
}>;
