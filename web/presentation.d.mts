import type {DeskRoute, RouteSnapshot} from './router.mjs';
export declare function isPresentationEnvelope(data:unknown):boolean;
export declare function createPresentationReceiver(options:Readonly<{
    channel:string;
    peerOrigin:string;
    peerWindow:Window;
    documentToken:string;
    deskId:string;
    bindingId?:number;
    router:ReturnType<typeof import('./router.mjs').createDeskRouter>;
    send:(bytes:string,targetOrigin:string)=>void;
    changed?:(event:Readonly<Record<string,unknown> & {type:string}>)=>void;
    cryptoObject?:Crypto;
}>):Readonly<{
    accept(event:MessageEvent):boolean;
    close():void;
    readonly state:Readonly<{document:string;discovered:boolean;highestSequence:number}>;
}>;
export declare function connectPresentationWindow(options:Readonly<{
    windowObject?:Window;
    router:ReturnType<typeof import('./router.mjs').createDeskRouter>;
    deskId:string;
    trustedOfficeOrigins?:readonly string[];
    cryptoObject?:Crypto;
    changed?:(event:Readonly<Record<string,unknown> & {type:string}>)=>void;
}>):Readonly<{documentToken:string|null;renewChannel():boolean;close():void}>;
export declare const presentationMessageRoutes:string;
