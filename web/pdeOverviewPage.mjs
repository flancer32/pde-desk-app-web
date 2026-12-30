import {formatTime} from './formatTime.mjs';
import {pageNode,pageStatus,mountOfficeRecoverySelector} from './pdePageView.mjs';
import {getOfficeDisplayNames} from './officeLabels.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any;resource:any;officeContextSelectionChanged?:(hash:string)=>void}} options */
export function mountPdeOverviewPage({document,section,capabilities,resource,officeContextSelectionChanged=()=>{}}) {
    const status=pageStatus(document,section,'Reading the local Desk state…');
    const selection=pageNode(document,'div',undefined,{class:'pde-overview-selection'});
    const facts=pageNode(document,'div',undefined,{class:'pde-overview-facts'});
    const links=pageNode(document,'nav',undefined,{'aria-label':'Desk administration'});
    const resourceLink=pageNode(document,'a',`Open ${resource?.name||'Resource'}`,{'href':resource?.entrypoint||'/','data-resource-entry':''});
    links.append(
        resourceLink,
        pageNode(document,'a','Manage access',{'href':'/pde/access','data-desk-route':'/pde/access'}),
        pageNode(document,'a','Settings',{'href':'/pde/connections','data-desk-route':'/pde/connections'}),
        pageNode(document,'a','Activity',{'href':'/pde/activity','data-desk-route':'/pde/activity'}),
    );
    section.append(selection,facts,links);
    let refreshGeneration=0;

    const refresh=async()=>{
        const generation=++refreshGeneration;
        status.textContent='Reading the local Desk state…';
        selection.replaceChildren();facts.replaceChildren();
        try {
            const state=await capabilities.readLocalInstallation();
            if(generation!==refreshGeneration)return;
            if(state?.status!=='available'){
                if(state?.scope==='office'){
                    status.textContent='Desk state is blocked until a saved Office is explicitly selected.';
                    const recovery=mountOfficeRecoverySelector({document,state,officeContextSelectionChanged,onSelect:()=>void refresh()});
                    if(recovery)selection.append(recovery);
                }else if(state?.status==='initializing')status.textContent='The local Desk state is still loading.';
                else status.textContent='Local Desk state is unavailable. No attachment, Policy or Resource state can be confirmed here.';
                return;
            }

            const resourceName=typeof resource?.name==='string'&&resource.name?resource.name:'this Resource';
            const officeOptions=state.officeOptions??[];
            const officeIndex=officeOptions.findIndex((/** @type {any} */ item)=>item.office===state.office);
            const officeLabel=officeIndex>=0?(officeOptions[officeIndex].officeDisplayName||getOfficeDisplayNames(officeOptions)[officeIndex]):'selected Office';
            const scope=state.scope==='office'?`Office ${officeLabel}`:'this Desk installation';
            const relationships=state.attachments??[];
            const policies=state.policies;
            status.textContent=`${resourceName} PDE overview · local state for ${scope}.`;
            const attachmentCount=relationships.length;
            facts.append(pageNode(document,'h3','Desk access state'));
            facts.append(pageNode(document,'p',attachmentCount
                ?`A saved Office relationship is present for ${scope}. A saved relationship does not establish a live connection or Resource availability.`
                :'No Office relationship is saved for this Desk. Add this Desk from Office to establish one.'));
            if(policies&&Number.isSafeInteger(policies.activeEntries)){
                facts.append(pageNode(document,'p',`${policies.activeEntries} active local Consumer ${policies.activeEntries===1?'Policy':'Policies'}${Number.isSafeInteger(policies.configuredOperationAssignments)?` with ${policies.configuredOperationAssignments} configured Operation choices`:''}.`));
            }else{
                facts.append(pageNode(document,'p','Local Consumer Policy state is unavailable.'));
            }
            const offices=pageNode(document,'section',undefined,{class:'desk-card pde-overview-offices'});
            offices.append(pageNode(document,'h3','Saved Office relationships'));
            const officeNames=getOfficeDisplayNames(officeOptions);
            if(officeOptions.length){
                const list=pageNode(document,'ul');
                officeOptions.forEach((/** @type {any} */ item,/** @type {number} */ index)=>list.append(pageNode(document,'li',item.officeDisplayName||officeNames[index])));
                offices.append(list);
            }else offices.append(pageNode(document,'p','No Office relationships are saved in this Desk.'));
            facts.append(offices);
            const gates=state.trustedGates??[];
            const gateSection=pageNode(document,'section',undefined,{class:'desk-card pde-overview-gates'});
            gateSection.append(pageNode(document,'h3','Locally trusted Gates'));
            if(gates.length){
                const list=pageNode(document,'ul');
                for(const gate of gates){
                    const origin=typeof gate.origin==='string'&&gate.origin!=='Not recorded'?gate.origin:'Gate origin not recorded';
                    list.append(pageNode(document,'li',origin));
                }
                gateSection.append(list);
            }else gateSection.append(pageNode(document,'p','No Gate trust is saved in this Desk.'));
            gateSection.append(pageNode(document,'p','These are saved local relationships and trust records. They do not confirm a live connection or Gate authority.'));
            facts.append(gateSection);
            facts.append(pageNode(document,'p','Gate Permission, live Office connectivity and Resource readiness are separate facts and are not confirmed by this local Desk view.'));
            const observedAt=Date.parse(state.observedAt);
            const observationTime=Number.isFinite(observedAt)?formatTime(observedAt):'time unavailable';
            facts.append(pageNode(document,'p',`Source: Desk Runtime Owner · Observed ${observationTime}.`));
        }catch{
            if(generation!==refreshGeneration)return;
            status.textContent='Local Desk state is unavailable. No attachment or Policy state can be confirmed here.';
        }
    };
    return Object.freeze({refresh});
}
