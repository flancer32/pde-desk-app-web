export type ResourceObservation = Readonly<{time:string; operation:string; outcome:string}>;
export type ResourceCommandResult = Readonly<{command:string; status:string; provenance?:string}>;
export type ResourcePresentationContext = Readonly<{
    container:HTMLElement;
    document:Document;
    operations:readonly Readonly<{code:string; definition:unknown}>[];
    observations:Readonly<{source:string; observedAt:string; window:string; certainty:string; entries:readonly ResourceObservation[]}>;
    commands:readonly Readonly<{code:string; description:string}>[];
    commandResults:readonly ResourceCommandResult[];
}>;
export type ResourcePresentation = Readonly<{
    branding?:Readonly<{title?:string; avatar?:string; theme?:string}>;
    about?:(context:ResourcePresentationContext)=>void;
    instructions?:(context:ResourcePresentationContext)=>void;
    dashboard?:(context:ResourcePresentationContext)=>void;
    monitor?:(context:ResourcePresentationContext)=>void;
    settings?:(context:ResourcePresentationContext)=>void;
}>;
