import type {DeskRoute, RouteSnapshot} from './router.mjs';
export declare function isPresentationEnvelope(data:unknown):boolean;
export declare function createPresentationReceiver(options:Readonly<{
    channel:string;
    peerOrigin:string;
    peerWindow:Window;
    documentToken:string;
    router:ReturnType<typeof import('./router.mjs').createDeskRouter>;
    send:(bytes:string,targetOrigin:string)=>void;
    changed?:(event:Readonly<Record<string,unknown> & {type:string}>)=>void;
    cryptoObject?:Crypto;
}>):Readonly<{
    accept(event:MessageEvent):boolean;
    close():void;
    readonly state:Readonly<{document:string;negotiated:boolean;highestSequence:number}>;
}>;
export declare const presentationMessageRoutes:string;
