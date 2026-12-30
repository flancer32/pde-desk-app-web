import {pageNode,pageStatus} from './pdePageView.mjs';
import {getOfficeDisplayNames} from './officeLabels.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any;resource:any;officeContextSelectionChanged?:(hash:string)=>void}} options */
export function mountPdeAccessPage({document,section,capabilities,resource,officeContextSelectionChanged=()=>{}}) {
    const accessStatus=pageStatus(document,section,'Reading the active Desk Runtime…');
    accessStatus.setAttribute('class','pde-access-status');
    const policy=pageNode(document,'div',undefined,{class:'pde-settings-policy'});
    const policyUnavailable=pageNode(document,'p','Choose an Office to view its Policies.');
    section.append(policyUnavailable,policy);
    if(typeof resource.refreshOperationCatalog==='function') {
        const button=/** @type {HTMLButtonElement} */ (pageNode(document,'button','Refresh catalogue'));
        button.type='button';
        button.addEventListener('click',async()=>{
            button.disabled=true;accessStatus.textContent='Refreshing Operation catalogue…';
            try {
                const diagnostic=await resource.refreshOperationCatalog();
                const editorCount=policyEditor?.replaceOperations?.() ?? null;
                if(diagnostic) {
                    const state=diagnostic.excludedCount || diagnostic.incomplete ? 'Partial' : diagnostic.acceptedCount ? 'Complete' : 'Empty';
                    accessStatus.textContent=`${state} catalogue refresh: ${diagnostic.acceptedCount} Operations, ${diagnostic.excludedCount} excluded. See browser console for details.`;
                    console.info('[mcp-catalogue]',{correlationId:diagnostic.correlationId,stage:'editor-update',
                        editor:policyEditor ? 'updated' : 'not-open',editorCount});
                } else accessStatus.textContent='Operation catalogue refreshed.';
            } catch(error) {
                accessStatus.textContent=error instanceof Error ? `Catalogue refresh failed: ${error.message}` : 'Catalogue refresh failed.';
            } finally {button.disabled=false;}
        });
        section.insertBefore(button,policyUnavailable);
    }
    /** @type {any} */ let policyEditor=null;
    let editorOffice='';
    const location=document.defaultView?.location;
    const beforeUnload=(/** @type {BeforeUnloadEvent} */ event)=>{
        if(!policyEditor?.hasUnsavedChanges?.())return;
        event.preventDefault();
        event.returnValue='';
    };
    document.defaultView?.addEventListener('beforeunload',beforeUnload);

    const selectedOffice=()=>{
        const values=new URLSearchParams(location?.hash?.replace(/^#/u,'')??'').getAll('office');
        return values.length===1?values[0]:'';
    };
    const refresh=async({resetSelection=false}={})=>{
        try {
            const state=await capabilities.readLocalInstallation();
            const options=/** @type {any[]} */ (state?.officeOptions??state?.attachments??[]);
            const current=selectedOffice();
            const selected=options.find((/** @type {any} */ item)=>item.office===current);
            if(state?.status!=='available') {
                accessStatus.textContent=state?.failure==='local-data-projection'
                    ? 'Desk Access data could not be projected from the local Runtime Owner. Refresh the page to retry.'
                    : state?.scope==='office'
                    ? 'The selected Office is unknown or its access state is unavailable. Use the shared Office context selector to choose a known Office.'
                    : 'Desk access state is unavailable.';
                policyUnavailable.hidden=false;
                if(state?.scope==='office'){
                    policy.hidden=true;
                    if(current!==editorOffice){policy.replaceChildren();policyEditor=null;editorOffice='';}
                }else if(policyEditor)await policyEditor.refresh({preserveStaged:true});
                return;
            }
            accessStatus.textContent='';
            if(!selected){
                policyUnavailable.textContent=options.length?'Select an Office with the shared Office context selector to view its Default policy and known Consumers.':'No Office attachment is available yet.';
                policyUnavailable.hidden=false;policy.replaceChildren();policyEditor=null;editorOffice='';return;
            }
            policyUnavailable.hidden=true;policy.hidden=false;
            if(policyEditor&&editorOffice!==current){
                policy.replaceChildren();policyEditor=null;editorOffice='';
            }
            if(!policyEditor){
                try {policyEditor=capabilities.mountPolicyEditor({container:policy,document,includeDefaultPolicy:true,...(resource.policyPresentation??{})});editorOffice=current;}
                catch {policy.replaceChildren(pageNode(document,'p','Policy administration is unavailable.'));return;}
            } else {policyEditor.replaceOperations?.();await policyEditor.refresh({preserveStaged:true,resetSelection});editorOffice=current;}
        } catch {
            accessStatus.textContent='Desk access state is unavailable.';
            policyUnavailable.hidden=false;
            if(policyEditor)await policyEditor.refresh({preserveStaged:true});
        }
    };
    const refreshPolicies=()=>{policyEditor?.replaceOperations?.();return policyEditor?.refresh({preserveStaged:true});};
    const prepareTargetChange=()=>policyEditor?.prepareTargetChange()??true;
    return Object.freeze({refresh,refreshPolicies,prepareTargetChange});
}
