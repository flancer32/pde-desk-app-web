import {pageNode,pageStatus} from './pdePageView.mjs';

/** @param {{document:Document;section:HTMLElement;capabilities:any;resource:any}} options */
export function mountPdeAccessPage({document,section,capabilities,resource}) {
    const accessStatus=pageStatus(document,section,'Reading the active Desk Runtime…');
    const catalog=pageNode(document,'ul'),defaults=pageNode(document,'section'),policy=pageNode(document,'div',undefined,{class:'pde-settings-policy'});
    section.append(pageNode(document,'h3','Resource Operation catalog'),catalog,pageNode(document,'h3','Default Exposition'),defaults,
        pageNode(document,'p','Default Exposition is used when a new Consumer Policy is initialized. Existing Consumer Policies remain independent.'),policy);
    /** @type {any} */ let policyEditor=null;

    const refresh=async()=>{
        try{const state=await capabilities.readLocalInstallation();if(state?.status!=='available')throw Error('unavailable');
            accessStatus.textContent='The Operation catalog and Defaults are from the active Desk Runtime Owner.';
            catalog.replaceChildren();for(const operation of state.operations??resource.operations??[])catalog.append(pageNode(document,'li',`${operation.code}: ${operation.description}`));
            defaults.replaceChildren();const operations=state.operations??resource.operations??[];
            for(const attachment of state.attachments??[]){
                const form=pageNode(document,'fieldset'),legend=pageNode(document,'legend',`${attachment.label||attachment.office} · ${attachment.office}`),checks=/** @type {HTMLInputElement[]} */ ([]);
                form.append(legend);for(const operation of operations){const label=pageNode(document,'label'),input=/** @type {HTMLInputElement} */ (pageNode(document,'input'));input.type='checkbox';input.value=operation.code;
                    input.checked=(attachment.defaultExposition??[]).includes(operation.code);label.append(input,document.createTextNode(` ${operation.code}`));form.append(label);checks.push(input);}
                const save=/** @type {HTMLButtonElement} */ (pageNode(document,'button','Review and save Default Exposition',{type:'button'})),result=pageNode(document,'p','',{'data-pde-status':'',role:'status'});
                save.addEventListener('click',async()=>{const codes=checks.filter(input=>input.checked).map(input=>input.value);
                    save.disabled=true;try{const saved=await capabilities.saveDefaultExposition({office:attachment.office,expected:attachment.defaultExposition??[],codes,
                        expectedRelationshipRevision:attachment.relationshipRevision});
                        if(saved?.status==='cancelled'){result.textContent='Save cancelled. No data was changed.';save.disabled=false;return;}
                        attachment.defaultExposition=codes;result.textContent='Default Exposition saved.';save.disabled=false;}
                    catch{result.textContent='Default Exposition changed elsewhere or could not be saved. Refresh and review it again.';save.disabled=false;}});
                form.append(save,result);defaults.append(form);
            }
        }catch{accessStatus.textContent='Desk access state is unavailable.';}
        if(!policyEditor){try{policyEditor=capabilities.mountPolicyEditor({container:policy,document,...(resource.policyPresentation??{})});}
            catch{policy.replaceChildren(pageNode(document,'p','Consumer Policy administration is unavailable.'));}}
        else await policyEditor.refresh({preserveStaged:true});
    };
    const refreshPolicies=()=>policyEditor?.refresh({preserveStaged:true});
    return Object.freeze({refresh,refreshPolicies});
}
