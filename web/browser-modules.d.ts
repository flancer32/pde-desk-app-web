// Browser hosts resolve these absolute module names through their delivery mapping.
declare module '/pde/desk/*';
declare module '/own/*';

interface MessageEvent {
    /** Internal SharedWorker-to-document routing metadata added to forwarded events. */
    runtimeClientId?: string;
    /** Internal callback for bounded diagnostics forwarded from the owner. */
    reportDiagnostic?:(record:{component:string;stage:string;outcome:string;reason?:string})=>void;
}
