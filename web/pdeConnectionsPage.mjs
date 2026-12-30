import {pageNode,pageStatus} from './pdePageView.mjs';
import {getOfficeDisplayNames} from './officeLabels.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any;officeContextSelectionChanged?:(hash:string)=>void}} options */
export function mountPdeConnectionsPage({document,section,capabilities,officeContextSelectionChanged=()=>{}}) {
    const connectionStatus=pageStatus(document,section,'Reading saved relationships…');
    const selection=pageNode(document,'div');
    const gates=pageNode(document,'section'),attachments=pageNode(document,'section');
    const installation=pageNode(document,'a','Installation identity and lifecycle',{href:'/pde/installation','data-desk-route':'/pde/installation'});
    const diagnosticDisclosure=/** @type {HTMLDetailsElement} */ (pageNode(document,'details'));
    const diagnosticSummary=pageNode(document,'summary','Technical diagnostics');
    const diagnosticContainer=pageNode(document,'div');
    diagnosticDisclosure.append(diagnosticSummary,diagnosticContainer);
    /** @type {{refresh:()=>Promise<any>}|null} */ let diagnosticsView=null;
    diagnosticDisclosure.addEventListener('toggle',()=>{
        if(!diagnosticDisclosure.open)return;
        try{diagnosticsView??=capabilities.mountDiagnostics({container:diagnosticContainer,document});}
        catch{diagnosticContainer.replaceChildren(pageNode(document,'p','Technical diagnostics are unavailable from this Desk view.'));}
    });
    section.append(selection,installation,diagnosticDisclosure);
    gates.append(pageNode(document,'h3','Gate trust'));attachments.append(pageNode(document,'h3','Office relationships'));section.append(gates,attachments);
    let refreshGeneration=0;
    const refresh=async()=>{
        const generation=++refreshGeneration;
        connectionStatus.textContent='Reading saved relationships…';
        try{const state=await capabilities.readLocalInstallation();
            if(generation!==refreshGeneration)return;
            if(state?.status!=='available'){
                gates.hidden=true;attachments.hidden=true;selection.replaceChildren();
                diagnosticDisclosure.open=false;diagnosticContainer.replaceChildren();diagnosticsView=null;
                if(state?.scope==='office'){
                    connectionStatus.textContent='Settings are blocked until a saved Office is explicitly selected.';
                    connectionStatus.textContent='The selected Office is unknown or unavailable. Use the shared Office context selector to recover or return to Desk-wide settings.';
                }else connectionStatus.textContent='Saved relationship settings are unavailable from the active Desk Runtime Owner.';
                return;
            }
            selection.replaceChildren();gates.hidden=false;attachments.hidden=false;
            connectionStatus.textContent='Settings · saved Gate trust and Office relationships are local records; they do not prove live connectivity, Gate Permission or Resource availability.';
            gates.replaceChildren(pageNode(document,'h3','Gate trust'));attachments.replaceChildren(pageNode(document,'h3','Office relationships'));
            for(const gate of state.trustedGates??[]){const row=pageNode(document,'article');row.append(pageNode(document,'p',gate.origin?`Trusted Gate at ${gate.origin}`:'Trusted Gate'));
                const details=pageNode(document,'details');details.append(pageNode(document,'summary','Inspect Gate identity'),pageNode(document,'p',`Gate identifier: ${gate.id||'unavailable'} · Fingerprint: ${gate.fingerprint||'unavailable'}`),pageNode(document,'pre',JSON.stringify(gate.publicKey,null,2)||'Public key unavailable.'));
                const remove=/** @type {HTMLButtonElement} */ (pageNode(document,'button','Remove trust',{type:'button'}));remove.addEventListener('click',async()=>{remove.disabled=true;
                    try{await capabilities.removeGateTrust({gate:gate.id});await refresh();}
                    catch{remove.disabled=false;connectionStatus.textContent='Gate trust removal failed or is unconfirmed.';}});
                row.append(details,remove);gates.append(row);}
            const officeOptions=state.officeOptions??[];
            const officeNames=getOfficeDisplayNames(officeOptions);
            const allAttachments=state.deskAttachments??state.attachments??[];
            if(state.scope==='office')attachments.append(pageNode(document,'p','Desk-wide Office relationships remain listed below; the selected Office context is reflected in the shared selector.'));
            for(const attachment of allAttachments){
                const index=officeOptions.findIndex((/** @type {any} */ item)=>item.office===attachment.office);
                const officeName=index>=0?(officeOptions[index].officeDisplayName||officeNames[index]):'Office';
                const row=pageNode(document,'article');row.append(pageNode(document,'p',`Saved relationship · ${officeName}`));
                const details=pageNode(document,'details');details.append(pageNode(document,'summary','Inspect Office relationship'),
                    pageNode(document,'p',`Office identifier: ${attachment.office} · Origin: ${attachment.origin||'unavailable'} · Fingerprint: ${attachment.fingerprint||'unavailable'}`),
                    pageNode(document,'pre',JSON.stringify(attachment.publicKey,null,2)||'Public key unavailable.'));
                if(state.scope==='office'&&attachment.office===state.office)row.setAttribute('data-selected-office','');
                const remove=/** @type {HTMLButtonElement} */ (pageNode(document,'button','Remove relationship',{type:'button'}));remove.addEventListener('click',async()=>{remove.disabled=true;
                    try{await capabilities.removeOfficeAttachment(attachment);await refresh();}
                    catch{remove.disabled=false;connectionStatus.textContent='Office relationship removal failed or is unconfirmed.';}});
                row.append(details,remove);attachments.append(row);}
            if(state.scope==='office'){
                const selected=(state.attachments??[]).find((/** @type {any} */ item)=>item.office===state.office);
                const detail=pageNode(document,'article',undefined,{class:'desk-card pde-selected-office-settings'});
                detail.append(pageNode(document,'h3','Selected Office settings'));
                if(selected){
                    const index=officeOptions.findIndex((/** @type {any} */ item)=>item.office===selected.office);
                    const officeName=index>=0?(officeOptions[index].officeDisplayName||officeNames[index]):'selected Office';
                    detail.append(pageNode(document,'p',`${officeName} has a saved relationship with this Desk.`));
                    detail.append(pageNode(document,'p','This record does not confirm a live connection or Gate authority. Office-scoped Default Exposition and Consumer Policies are available under Access.'));
                }else detail.append(pageNode(document,'p','No saved relationship details are available for the selected Office.'));
                attachments.append(detail);
            }
            if(!(state.trustedGates??[]).length)gates.append(pageNode(document,'p','No Gate trust records.'));
            if(!(state.attachments??[]).length)attachments.append(pageNode(document,'p','No Office relationships.'));
            if(diagnosticDisclosure.open&&diagnosticsView)void diagnosticsView.refresh();
        }catch{if(generation!==refreshGeneration)return;connectionStatus.textContent='Saved relationship details are unavailable from the active Desk Runtime Owner.';}
    };
    return Object.freeze({refresh});
}
