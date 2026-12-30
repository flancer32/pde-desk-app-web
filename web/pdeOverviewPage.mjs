import {formatTime} from './formatTime.mjs';
import {pageNode,pageStatus} from './pdePageView.mjs';
import {getOfficeDisplayNames} from './officeLabels.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any;resource:any;officeContextSelectionChanged?:(hash:string)=>void}} options */
export function mountPdeOverviewPage({document,section,capabilities,resource,officeContextSelectionChanged=()=>{}}) {
    const status=pageStatus(document,section,'Reading the local Desk state…');
    const facts=pageNode(document,'div',undefined,{class:'pde-overview-facts'});
    section.append(facts);
    let refreshGeneration=0;

    const refresh=async()=>{
        const generation=++refreshGeneration;
        status.textContent='Reading the local Desk state…';
        facts.replaceChildren();
        try {
            const state=await capabilities.readLocalInstallation();
            if(generation!==refreshGeneration)return;
            if(state?.status!=='available'){
                if(state?.failure==='local-data-projection'||state?.failure==='invalid-operation-catalogue')status.textContent='The Desk Runtime Owner data could not be projected for this Overview. Refresh the page to retry.';
                else if(state?.scope==='office')status.textContent='The selected Office is unknown or unavailable. Use the shared Office selector to choose a saved Office or return to the Desk-wide view.';
                else if(state?.status==='initializing')status.textContent='The local Desk state is still loading.';
                else status.textContent='Local Desk state is unavailable. No attachment, Policy or Resource state can be confirmed here.';
                return;
            }

            const resourceName=typeof resource?.name==='string'&&resource.name?resource.name:'Desk';
            const officeOptions=state.officeOptions??[];
            const officeIndex=officeOptions.findIndex((/** @type {any} */ item)=>item.office===state.office);
            const officeLabel=officeIndex>=0?(officeOptions[officeIndex].officeDisplayName||getOfficeDisplayNames(officeOptions)[officeIndex]):'selected Office';
            const scope=state.scope==='office'?`Office ${officeLabel}`:'this Desk installation';
            const relationships=state.attachments??[];
            const policies=state.policies;
            const allRelationships=state.deskAttachments??relationships;
            const deskPolicies=state.deskPolicies??policies;
            status.textContent=`${resourceName} PDE overview · Desk-wide context${state.scope==='office'?` with details for ${scope}`:''}.`;
            facts.append(pageNode(document,'h3','Desk-wide overview'));
            facts.append(pageNode(document,'p',allRelationships.length
                ?`${allRelationships.length} saved Office ${allRelationships.length===1?'relationship':'relationships'} are known to this Desk. Saved relationships do not establish live connections or Resource availability.`
                :'No Office relationship is saved in this Desk. Its Desk-wide overview is available and empty.'));
            if(deskPolicies&&Number.isSafeInteger(deskPolicies.activeEntries)){
                facts.append(pageNode(document,'p',`${deskPolicies.activeEntries} active local Consumer ${deskPolicies.activeEntries===1?'Policy':'Policies'} across known Offices${Number.isSafeInteger(deskPolicies.configuredOperationAssignments)?` with ${deskPolicies.configuredOperationAssignments} configured Operation choices`:''}.`));
            }else{
                facts.append(pageNode(document,'p','Local Consumer Policy state is unavailable.'));
            }
            const consumers=state.deskConsumers??state.consumers??[];
            const consumerSection=pageNode(document,'section',undefined,{class:'desk-card pde-overview-consumers'});
            consumerSection.append(pageNode(document,'h3','Known Consumer relationships'));
            if(consumers.length){
                const list=pageNode(document,'ul');
                for(const consumer of consumers){
                    const index=officeOptions.findIndex((/** @type {any} */ item)=>item.office===consumer.office);
                    const officeName=index>=0?(officeOptions[index].officeDisplayName||officeNames[index]):'Office name unavailable';
                    list.append(pageNode(document,'li',`${consumer.name||'Consumer name unavailable'} · ${officeName}`));
                }
                consumerSection.append(list);
            }else consumerSection.append(pageNode(document,'p','No active local Consumer relationships are known to this Desk.'));
            facts.append(consumerSection);
            const offices=pageNode(document,'section',undefined,{class:'desk-card pde-overview-offices'});
            offices.append(pageNode(document,'h3','Saved Office relationships'));
            const officeNames=getOfficeDisplayNames(officeOptions);
            if(allRelationships.length){
                const list=pageNode(document,'ul');
                allRelationships.forEach((/** @type {any} */ item,/** @type {number} */ index)=>{
                    const optionIndex=officeOptions.findIndex((/** @type {any} */ option)=>option.office===item.office);
                    const name=optionIndex>=0?(officeOptions[optionIndex].officeDisplayName||officeNames[optionIndex]):`Office ${index+1}`;
                    list.append(pageNode(document,'li',name));
                });
                offices.append(list);
            }else offices.append(pageNode(document,'p','No Office relationships are saved in this Desk.'));
            facts.append(offices);
            if(state.scope==='office'){
                const detail=pageNode(document,'section',undefined,{class:'desk-card pde-overview-office-detail'});
                detail.append(pageNode(document,'h3',`Selected Office · ${officeLabel}`));
                detail.append(pageNode(document,'p',relationships.length
                    ?'A saved local Office relationship is present. This does not confirm a live channel, Gate Permission or authority.'
                    :'No relationship details are available for this Office.'));
                if(policies&&Number.isSafeInteger(policies.activeEntries))detail.append(pageNode(document,'p',
                    `${policies.activeEntries} active local Consumer ${policies.activeEntries===1?'Policy':'Policies'} are associated with this Office.`));
                const officeConsumers=state.consumers??[];
                if(officeConsumers.length){
                    const list=pageNode(document,'ul');
                    officeConsumers.forEach((/** @type {any} */ consumer)=>list.append(pageNode(document,'li',consumer.name||'Consumer name unavailable')));
                    detail.append(pageNode(document,'h4','Known Consumers'));detail.append(list);
                }
                facts.append(detail);
            }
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
