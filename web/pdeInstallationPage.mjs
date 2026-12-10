import {pageNode,pageStatus} from './pdePageView.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any}} options */
export function mountPdeInstallationPage({document,section,capabilities}) {
    const installationStatus=pageStatus(document,section,'Reading installation…');
    const identity=pageNode(document,'dl'),identityDetails=pageNode(document,'details');
    identityDetails.append(pageNode(document,'summary','Inspect installation identity'),identity);
    const reset=/** @type {HTMLButtonElement} */ (pageNode(document,'button','Reset PDE installation',{type:'button'}));reset.disabled=true;
    const resetStatus=pageNode(document,'p','',{'data-pde-status':'',role:'status'});section.append(identityDetails,reset,resetStatus);
    const refresh=async()=>{
        const availability=capabilities.getAdminAvailability();reset.disabled=!availability.policy.available;
        try{const state=await capabilities.readLocalInstallation();if(state?.status!=='available')throw Error('unavailable');
            installationStatus.textContent='Identity is read from the active Desk Runtime Owner.';identity.replaceChildren();
            identity.append(pageNode(document,'dt','Desk installation'),pageNode(document,'dd',state.installation?.id||'unavailable'));
            if(state.installation?.publicKey?.x)identity.append(pageNode(document,'dt','Public identity key'),pageNode(document,'dd',state.installation.publicKey.x));
        }catch{installationStatus.textContent='Desk installation details are unavailable.';identity.replaceChildren();}
    };
    reset.addEventListener('click',async()=>{reset.disabled=true;resetStatus.textContent='Closing this Desk installation…';
        try{const result=await capabilities.resetDeskInstallation({onBlocked:()=>{resetStatus.textContent='Reset is waiting for another tab or Office window using this Desk.';}});
            if(result?.status==='cancelled'){resetStatus.textContent='Reset cancelled. No data was changed.';reset.disabled=false;return;}
            resetStatus.textContent='PDE installation reset.';}
        catch{resetStatus.textContent='PDE installation reset failed or is unconfirmed.';reset.disabled=false;}});
    return Object.freeze({refresh});
}
