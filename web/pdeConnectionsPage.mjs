import {pageNode,pageStatus} from './pdePageView.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any}} options */
export function mountPdeConnectionsPage({document,section,capabilities}) {
    const connectionStatus=pageStatus(document,section,'Reading saved relationships…');
    const gates=pageNode(document,'section'),attachments=pageNode(document,'section');
    gates.append(pageNode(document,'h3','Gate trust'));attachments.append(pageNode(document,'h3','Office relationships'));section.append(gates,attachments);
    const refresh=async()=>{
        try{const state=await capabilities.readLocalInstallation();if(state?.status!=='available')throw Error('unavailable');
            connectionStatus.textContent='Saved relationships are local records; they do not prove live connectivity or Consumer authorization.';
            gates.replaceChildren(pageNode(document,'h3','Gate trust'));attachments.replaceChildren(pageNode(document,'h3','Office relationships'));
            for(const gate of state.trustedGates??[]){const row=pageNode(document,'article');row.append(pageNode(document,'p',`${gate.origin||'Trusted Gate'} · ${gate.fingerprint||'identity details available'}`));
                const details=pageNode(document,'details');details.append(pageNode(document,'summary','Inspect public key'),pageNode(document,'pre',JSON.stringify(gate.publicKey,null,2)||'Public key unavailable.'));
                const remove=/** @type {HTMLButtonElement} */ (pageNode(document,'button','Remove trust',{type:'button'}));remove.addEventListener('click',async()=>{remove.disabled=true;
                    try{await capabilities.removeGateTrust({gate:gate.id});await refresh();}
                    catch{remove.disabled=false;connectionStatus.textContent='Gate trust removal failed or is unconfirmed.';}});
                row.append(details,remove);gates.append(row);}
            for(const attachment of state.attachments??[]){const row=pageNode(document,'article');row.append(pageNode(document,'p',`${attachment.label||attachment.origin||'Office relationship'} · ${attachment.office}`));
                const details=pageNode(document,'details');details.append(pageNode(document,'summary','Inspect public key'),pageNode(document,'pre',JSON.stringify(attachment.publicKey,null,2)||'Public key unavailable.'));
                const remove=/** @type {HTMLButtonElement} */ (pageNode(document,'button','Remove relationship',{type:'button'}));remove.addEventListener('click',async()=>{remove.disabled=true;
                    try{await capabilities.removeOfficeAttachment(attachment);await refresh();}
                    catch{remove.disabled=false;connectionStatus.textContent='Office relationship removal failed or is unconfirmed.';}});
                row.append(details,remove);attachments.append(row);}
            if(!(state.trustedGates??[]).length)gates.append(pageNode(document,'p','No Gate trust records.'));
            if(!(state.attachments??[]).length)attachments.append(pageNode(document,'p','No Office relationships.'));
        }catch{connectionStatus.textContent='Saved relationship details are unavailable from the active Desk Runtime Owner.';}
    };
    return Object.freeze({refresh});
}
