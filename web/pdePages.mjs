// @ts-check

/** Mount the shared, responsibility-scoped PDE administration views. */
const ROUTES = Object.freeze(['/pde/access','/pde/connections','/pde/activity','/pde/installation']);

/** @param {Pde_Desk_Web_PagesOptions} options @returns {Pde_Desk_Web_Pages} */
export function mountPdePages({document,container,capabilities,resource,templateRoot}) {
    if(!document?.createElement||!container?.replaceChildren||!capabilities||typeof resource?.name!=='string'||!templateRoot)
        throw Error('Invalid common PDE page dependencies');
    for(const name of ['readLocalInstallation','mountPolicyEditor','mountDiagnostics'])
        if(typeof capabilities[name]!=='function')throw Error(`Desk capability is unavailable: ${name}`);
    /** @type {(tag:string,text?:string,attrs?:Record<string,string>)=>HTMLElement} */
    const node=(tag,text,attrs={})=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;
        for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);return el;};
    const root=templateRoot,views=new Map();
    const shell=document;
    const nav=document.querySelector?.('nav[aria-label="Desk pages"]')??root.querySelector('nav[aria-label="Desk pages"]');
    if(!nav||!root.querySelector('main'))throw Error('Adapted common PDE template is missing its navigation or main region');
    for(const route of ROUTES){const section=root.querySelector(`[data-pde-page="${route}"]`);
        if(!section)throw Error(`Adapted common PDE template is missing ${route}`);views.set(route,section);}
    for(const link of shell.querySelectorAll('[data-resource-entry]'))link.setAttribute('href',resource.entrypoint||'/');
    document.body?.setAttribute('data-desk-context','pde');container.replaceChildren(root);
    /** @param {HTMLElement} section @param {string} [text] */
    const status=(section,text='')=>{let output=section.querySelector('[data-pde-status]');
        if(!output){output=node('p',undefined,{'data-pde-status':'',role:'status','aria-live':'polite'});section.append(output);}
        output.textContent=text;return output;};

    const access=views.get('/pde/access'),accessStatus=status(access,'Reading the active Desk Runtime…');
    const catalog=node('ul'),defaults=node('section'),policy=node('div',undefined,{class:'pde-settings-policy'});
    access.append(node('h3','Resource Operation catalog'),catalog,node('h3','Default Exposition'),defaults,
        node('p','Default Exposition is used when a new Consumer Policy is initialized. Existing Consumer Policies remain independent.'),policy);
    /** @type {any} */ let policyEditor=null;

    const connections=views.get('/pde/connections'),connectionStatus=status(connections,'Reading saved relationships…');
    const gates=node('section');gates.append(node('h3','Gate trust'));
    const attachments=node('section');attachments.append(node('h3','Office relationships'));
    connections.append(gates,attachments);

    const activity=views.get('/pde/activity'),activityStatus=status(activity,'Reading PDE activity…');
    const diagnostics=node('div');activity.append(diagnostics);let diagnosticsView;
    const installation=views.get('/pde/installation'),installationStatus=status(installation,'Reading installation…');
    const identity=node('dl'),identityDetails=node('details');
    identityDetails.append(node('summary','Inspect installation identity'),identity);
    const reset=/** @type {HTMLButtonElement} */ (node('button','Reset PDE installation',{type:'button'}));reset.disabled=true;
    const resetStatus=node('p','',{'data-pde-status':'',role:'status'});installation.append(identityDetails,reset,resetStatus);

    const refreshConnections=async()=>{
        try{const state=await capabilities.readLocalInstallation();if(state?.status!=='available')throw Error('unavailable');
            connectionStatus.textContent='Saved relationships are local records; they do not prove live connectivity or Consumer authorization.';
            gates.replaceChildren(node('h3','Gate trust'));attachments.replaceChildren(node('h3','Office relationships'));
            for(const gate of state.trustedGates??[]){const row=node('article');row.append(node('p',`${gate.origin||'Trusted Gate'} · ${gate.fingerprint||'identity details available'}`));
                const details=node('details');details.append(node('summary','Inspect public key'),node('pre',JSON.stringify(gate.publicKey,null,2)||'Public key unavailable.'));
                const remove=/** @type {HTMLButtonElement} */ (node('button','Remove trust',{type:'button'}));remove.addEventListener('click',async()=>{remove.disabled=true;
                    try{await capabilities.removeGateTrust({gate:gate.id});await refreshConnections();}
                    catch{remove.disabled=false;connectionStatus.textContent='Gate trust removal failed or is unconfirmed.';}});
                row.append(details,remove);gates.append(row);}
            for(const attachment of state.attachments??[]){const row=node('article');row.append(node('p',`${attachment.label||attachment.origin||'Office relationship'} · ${attachment.office}`));
                const details=node('details');details.append(node('summary','Inspect public key'),node('pre',JSON.stringify(attachment.publicKey,null,2)||'Public key unavailable.'));
                const remove=/** @type {HTMLButtonElement} */ (node('button','Remove relationship',{type:'button'}));remove.addEventListener('click',async()=>{remove.disabled=true;
                    try{await capabilities.removeOfficeAttachment(attachment);await refreshConnections();}
                    catch{remove.disabled=false;connectionStatus.textContent='Office relationship removal failed or is unconfirmed.';}});
                row.append(details,remove);attachments.append(row);}
            if(!(state.trustedGates??[]).length)gates.append(node('p','No Gate trust records.'));
            if(!(state.attachments??[]).length)attachments.append(node('p','No Office relationships.'));
        }catch{connectionStatus.textContent='Saved relationship details are unavailable from the active Desk Runtime Owner.';}
    };
    const refreshAccess=async()=>{
        try{const state=await capabilities.readLocalInstallation();if(state?.status!=='available')throw Error('unavailable');
            accessStatus.textContent='The Operation catalog and Defaults are from the active Desk Runtime Owner.';
            catalog.replaceChildren();for(const operation of state.operations??resource.operations??[])catalog.append(node('li',`${operation.code}: ${operation.description}`));
            defaults.replaceChildren();const operations=state.operations??resource.operations??[];
            for(const attachment of state.attachments??[]){
                const form=node('fieldset'),legend=node('legend',`${attachment.label||attachment.office} · ${attachment.office}`),checks=/** @type {HTMLInputElement[]} */ ([]);
                form.append(legend);for(const operation of operations){const label=node('label'),input=/** @type {HTMLInputElement} */ (node('input'));input.type='checkbox';input.value=operation.code;
                    input.checked=(attachment.defaultExposition??[]).includes(operation.code);label.append(input,document.createTextNode(` ${operation.code}`));form.append(label);checks.push(input);}
                const save=/** @type {HTMLButtonElement} */ (node('button','Review and save Default Exposition',{type:'button'})),result=node('p','',{'data-pde-status':'',role:'status'});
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
            catch{policy.replaceChildren(node('p','Consumer Policy administration is unavailable.'));}}
        else await policyEditor.refresh({preserveStaged:true});
    };
    const refreshActivity=async()=>{
        try{diagnosticsView??=capabilities.mountDiagnostics({container:diagnostics,document});
            const result=await diagnosticsView.refresh();activityStatus.textContent=result.status==='available'||result.status==='empty'?
                `${result.count} local diagnostic records observed.`:'Local PDE activity is unavailable.';}
        catch{activityStatus.textContent='Local PDE activity is unavailable.';}
    };
    const refreshInstallation=async()=>{
        const availability=capabilities.getAdminAvailability();reset.disabled=!availability.policy.available;
        try{const state=await capabilities.readLocalInstallation();if(state?.status!=='available')throw Error('unavailable');
            installationStatus.textContent='Identity is read from the active Desk Runtime Owner.';identity.replaceChildren();
            identity.append(node('dt','Desk installation'),node('dd',state.installation?.id||'unavailable'));
            if(state.installation?.publicKey?.x)identity.append(node('dt','Public identity key'),node('dd',state.installation.publicKey.x));
        }catch{installationStatus.textContent='Desk installation details are unavailable.';identity.replaceChildren();}
    };
    const refreshPolicies=()=>policyEditor?.refresh({preserveStaged:true});
    reset.addEventListener('click',async()=>{reset.disabled=true;resetStatus.textContent='Closing this Desk installation…';
        try{const result=await capabilities.resetDeskInstallation({onBlocked:()=>{resetStatus.textContent='Reset is waiting for another tab or Office window using this Desk.';}});
            if(result?.status==='cancelled'){resetStatus.textContent='Reset cancelled. No data was changed.';reset.disabled=false;return;}
            resetStatus.textContent='PDE installation reset.';}
        catch{resetStatus.textContent='PDE installation reset failed or is unconfirmed.';reset.disabled=false;}});
    /** @param {{route?:string|null}} [change] */
    const render=({route}={})=>{for(const [path,section] of views)section.hidden=path!==route;
        for(const link of shell.querySelectorAll('[data-desk-route]')){const target=link.getAttribute('data-desk-route');
            if(link.getAttribute('data-desk-section')==='pde'){if(typeof route==='string'&&ROUTES.includes(route))link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');}
            else if(target===route)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}
        if(route==='/pde/access')void refreshAccess();if(route==='/pde/connections')void refreshConnections();
        if(route==='/pde/activity')void refreshActivity();if(route==='/pde/installation')void refreshInstallation();};
    return Object.freeze({render,ready:Promise.resolve(),refreshAccess,refreshConnections,refreshActivity,refreshInstallation,refreshPolicies});
}

export const __deps__=Object.freeze({mountPdePages:Object.freeze({})});
