import {pageNode,pageStatus} from './pdePageView.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any;resource:any;officeContextSelectionChanged?:(hash:string)=>void}} options */
export function mountPdeAccessPage({document,section,capabilities,resource,officeContextSelectionChanged=()=>{}}) {
    const accessStatus=pageStatus(document,section,'Reading the active Desk Runtime…');
    const officeLabel=pageNode(document,'label','Office',{'class':'pde-access-office'});
    const officeSelect=/** @type {HTMLSelectElement} */ (pageNode(document,'select',undefined,{'aria-label':'Office','class':'pde-access-office-select'}));
    officeLabel.append(officeSelect);
    const policy=pageNode(document,'div',undefined,{class:'pde-settings-policy'});
    const policyUnavailable=pageNode(document,'p','Choose an Office to view its Policies.');
    section.append(officeLabel,policyUnavailable,policy);
    /** @type {any} */ let policyEditor=null;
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
            for(const attachment of options){
                const names=[...new Set((attachment.officeNames??[]).map((/** @type {any} */ item)=>item.officeName).filter((/** @type {any} */ value)=>typeof value==='string'))];
                const scopedNames=attachment.officeNames??[];
                const gateAccounts=new Set(scopedNames.map((/** @type {any} */ item)=>JSON.stringify([item.gate,item.account])));
                const label=attachment.officeName|| (names.length?`Office codes: ${names.join(', ')}${gateAccounts.size>1?` · ${gateAccounts.size} Gate accounts`:''}`
                    :`Office name pending metadata · ${options.indexOf(attachment)+1}`);
                const option=/** @type {HTMLOptionElement} */ (pageNode(document,'option',label));
                option.value=attachment.office;option.selected=attachment.office===current;officeSelect.append(option);
            }
            officeSelect.disabled=options.length===0;
            const selected=options.find((/** @type {any} */ item)=>item.office===current);
            if(state?.status!=='available') {
                accessStatus.textContent=state?.scope==='office'
                    ? 'The selected Office is unknown or its access state is unavailable. Choose a known Office to continue.'
                    : 'Desk access state is unavailable.';
                policyUnavailable.hidden=false;
                policy.replaceChildren();
                if(policyEditor){policyEditor=null;}
                return;
            }
            accessStatus.textContent='Policies are read from the active Desk Runtime Owner. Names describe relationships and do not determine their identity.';
            if(!selected){
                policyUnavailable.textContent=options.length?'Choose an Office to view its Default policy and known Consumers.':'No Office attachment is available yet.';
                policyUnavailable.hidden=false;policy.replaceChildren();policyEditor=null;return;
            }
            policyUnavailable.hidden=true;
            if(!policyEditor){
                try {policyEditor=capabilities.mountPolicyEditor({container:policy,document,includeDefaultPolicy:true,...(resource.policyPresentation??{})});}
                catch {policy.replaceChildren(pageNode(document,'p','Policy administration is unavailable.'));return;}
            } else await policyEditor.refresh({preserveStaged:true,resetSelection});
        } catch {
            accessStatus.textContent='Desk access state is unavailable.';
            policyUnavailable.hidden=false;
        }
    };
    const refreshPolicies=()=>policyEditor?.refresh({preserveStaged:true});
    const prepareTargetChange=()=>policyEditor?.prepareTargetChange()??true;
    return Object.freeze({refresh,refreshPolicies,prepareTargetChange});
}
