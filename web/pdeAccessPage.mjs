import {pageNode,pageStatus} from './pdePageView.mjs';
import {getOfficeDisplayNames} from './officeLabels.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any;resource:any;officeContextSelectionChanged?:(hash:string)=>void}} options */
export function mountPdeAccessPage({document,section,capabilities,resource,officeContextSelectionChanged=()=>{}}) {
    const accessStatus=pageStatus(document,section,'Reading the active Desk Runtime…');
    accessStatus.setAttribute('class','pde-access-status');
    const officeLabel=pageNode(document,'label','Office',{'class':'pde-access-office'});
    const officeSelect=/** @type {HTMLSelectElement} */ (pageNode(document,'select',undefined,{'aria-label':'Office','class':'pde-access-office-select'}));
    officeLabel.append(officeSelect);
    const policy=pageNode(document,'div',undefined,{class:'pde-settings-policy'});
    const policyUnavailable=pageNode(document,'p','Choose an Office to view its Policies.');
    section.append(officeLabel,policyUnavailable,policy);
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
        section.insertBefore(button,officeLabel);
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
    const chooseOffice=(/** @type {string} */ office)=>{
        if(policyEditor&&!policyEditor.prepareTargetChange()) {officeSelect.value=selectedOffice();return;}
        const currentHash=location?.hash??'';
        const params=new URLSearchParams(currentHash.startsWith('#')?currentHash.slice(1):currentHash);
        params.delete('office');
        if(office)params.set('office',office);
        const hash=params.toString();
        const pathname=location?.pathname??'/pde/access';
        const search=location?.search??'';
        document.defaultView?.history?.replaceState?.(null,'',`${pathname}${search}${hash?`#${hash}`:''}`);
        officeContextSelectionChanged(location?.hash??'');
        if(!hash)officeSelect.value='';
        void refresh({resetSelection:true});
    };
    officeSelect.addEventListener('change',()=>chooseOffice(officeSelect.value));

    const refresh=async({resetSelection=false}={})=>{
        try {
            const state=await capabilities.readLocalInstallation();
            const options=/** @type {any[]} */ (state?.officeOptions??state?.attachments??[]);
            const current=selectedOffice();
            officeSelect.replaceChildren();
            const placeholder=/** @type {HTMLOptionElement} */ (pageNode(document,'option','Choose an Office'));placeholder.value='';officeSelect.append(placeholder);
            const officeDisplayNames=getOfficeDisplayNames(options);
            options.forEach((/** @type {any} */ attachment,/** @type {number} */ index)=>{
                const label=attachment.officeDisplayName||officeDisplayNames[index];
                const option=/** @type {HTMLOptionElement} */ (pageNode(document,'option',label));
                option.value=attachment.office;option.selected=attachment.office===current;officeSelect.append(option);
            });
            officeSelect.disabled=options.length===0;
            const selected=options.find((/** @type {any} */ item)=>item.office===current);
            if(state?.status!=='available') {
                accessStatus.textContent=state?.scope==='office'
                    ? 'The selected Office is unknown or its access state is unavailable. Choose a known Office to continue.'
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
                policyUnavailable.textContent=options.length?'Choose an Office to view its Default policy and known Consumers.':'No Office attachment is available yet.';
                policyUnavailable.hidden=false;policy.replaceChildren();policyEditor=null;editorOffice='';return;
            }
            policyUnavailable.hidden=true;policy.hidden=false;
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
