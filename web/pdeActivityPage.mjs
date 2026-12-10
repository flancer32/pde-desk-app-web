import {pageNode,pageStatus} from './pdePageView.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any}} options */
export function mountPdeActivityPage({document,section,capabilities}) {
    const activityStatus=pageStatus(document,section,'Reading PDE activity…');
    const diagnostics=pageNode(document,'div');section.append(diagnostics);let diagnosticsView;
    const refresh=async()=>{
        try{diagnosticsView??=capabilities.mountDiagnostics({container:diagnostics,document});
            const result=await diagnosticsView.refresh();activityStatus.textContent=result.status==='available'||result.status==='empty'?
                `${result.count} local diagnostic records observed.`:'Local PDE activity is unavailable.';}
        catch{activityStatus.textContent='Local PDE activity is unavailable.';}
    };
    return Object.freeze({refresh});
}
