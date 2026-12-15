export type DeskRoute = '/pde/overview' | '/pde/access' | '/pde/connections' | '/pde/activity' | '/pde/installation';
export type RouteSnapshot = Readonly<{route:DeskRoute|null; revision:number}>;
export declare const DESK_ROUTES:readonly DeskRoute[];
export declare function createDeskRouter(options?:Readonly<{
    windowObject?:Window;
    documentObject?:Document;
    changed?:(event:RouteSnapshot & {source:string})=>void;
    beforeNavigate?:(event:Readonly<{from:DeskRoute|null;to:DeskRoute|null;source:string}>)=>boolean;
}>):Readonly<{
    start():RouteSnapshot;
    navigate(route:DeskRoute):Promise<Readonly<{status:string; code?:string; route:DeskRoute|null; revision:number}>>;
    subscribe(listener:(snapshot:RouteSnapshot, source:string)=>void):()=>boolean;
    readonly state:RouteSnapshot;
    close():void;
}>;
