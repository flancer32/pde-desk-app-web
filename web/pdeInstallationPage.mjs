import {pageNode,pageStatus,mountOfficeRecoverySelector} from './pdePageView.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any;officeContextSelectionChanged?:(hash:string)=>void}} options */
export function mountPdeInstallationPage({document,section,capabilities,officeContextSelectionChanged=()=>{}}) {
    const installationStatus=pageStatus(document,section,'Reading installation…');
    const selection=pageNode(document,'div');
    const identity=pageNode(document,'dl'),identityDetails=pageNode(document,'details');
    identityDetails.append(pageNode(document,'summary','Inspect installation identity'),identity);
    const reset=/** @type {HTMLButtonElement} */ (pageNode(document,'button','Reset PDE installation',{type:'button'}));reset.disabled=true;
    const resetStatus=pageNode(document,'p','',{'data-pde-status':'',role:'status'});section.append(selection,identityDetails,reset,resetStatus);
    let refreshGeneration=0;
    const refresh=async()=>{
        const generation=++refreshGeneration;
        installationStatus.textContent='Reading installation…';
        const availability=capabilities.getAdminAvailability();reset.disabled=true;
        try{const state=await capabilities.readLocalInstallation();
            if(generation!==refreshGeneration)return;
            if(state?.status!=='available'){
                identity.replaceChildren();identityDetails.hidden=true;reset.disabled=true;selection.replaceChildren();
                if(state?.scope==='office'){
                    installationStatus.textContent='Installation details are blocked until a saved Office is explicitly selected.';
                    const recovery=mountOfficeRecoverySelector({document,state,officeContextSelectionChanged,onSelect:()=>void refresh()});
                    if(recovery)selection.append(recovery);
                }else installationStatus.textContent='Desk installation details are unavailable.';
                return;
            }
            selection.replaceChildren();identityDetails.hidden=false;reset.disabled=!availability.policy.available;
            installationStatus.textContent='Identity is read from the active Desk Runtime Owner.';identity.replaceChildren();
            identity.append(pageNode(document,'dt','Desk installation'),pageNode(document,'dd',state.installation?.id||'unavailable'));
            if(state.installation?.publicKey?.x)identity.append(pageNode(document,'dt','Public identity key'),pageNode(document,'dd',state.installation.publicKey.x));
        }catch{if(generation!==refreshGeneration)return;installationStatus.textContent='Desk installation details are unavailable.';identity.replaceChildren();identityDetails.hidden=true;reset.disabled=true;}
    };
    reset.addEventListener('click',async()=>{reset.disabled=true;resetStatus.textContent='Closing this Desk installation…';
        try{const result=await capabilities.resetDeskInstallation({onBlocked:()=>{resetStatus.textContent='Reset is waiting for another tab or Office window using this Desk.';}});
            if(result?.status==='cancelled'){resetStatus.textContent='Reset cancelled. No data was changed.';await refresh();return;}
            resetStatus.textContent='PDE installation reset.';}
        catch{resetStatus.textContent='PDE installation reset failed or is unconfirmed.';await refresh();}});
    return Object.freeze({refresh});
}
