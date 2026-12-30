import {getOfficeDisplayNames} from './officeLabels.mjs';

/** @param {Document} document @param {string} tag @param {string} [text] @param {Record<string,string>} [attrs] */
export function pageNode(document,tag,text,attrs={}) {
    const element=document.createElement(tag);
    const componentClass={article:'desk-card',button:'desk-button',select:'desk-select',textarea:'desk-textarea'}[tag];
    const classes=[componentClass,attrs.role==='status'?'desk-status':null,attrs.class].filter(Boolean).join(' ');
    if(classes)element.className=classes;
    if(text!==undefined)element.textContent=text;
    for(const [key,value] of Object.entries(attrs))element.setAttribute(key,value);
    return element;
}

/** @param {Document} document @param {HTMLElement} section @param {string} text */
export function pageStatus(document,section,text) {
    let output=section.querySelector('[data-pde-status]');
    if(!output){output=pageNode(document,'p',undefined,{'data-pde-status':'',role:'status','aria-live':'polite'});section.append(output);}
    output.textContent=text;
    return output;
}
/** Mount the one Office selector shared by the common PDE pages. */
/** @param {{document:Document;container:HTMLElement;capabilities:any;officeContextSelectionChanged?:(hash:string)=>void;onSelectionChange:()=>void;beforeSelectionChange?:()=>boolean}} options */
export function mountOfficeSelector({document,container,capabilities,officeContextSelectionChanged=()=>{},onSelectionChange,beforeSelectionChange=()=>true}) {
    const section=pageNode(document,'section',undefined,{class:'pde-office-context','aria-label':'Office context'});
    const label=pageNode(document,'label','Office context');
    const select=/** @type {HTMLSelectElement} */ (pageNode(document,'select',undefined,{'aria-label':'Office context'}));
    const message=pageNode(document,'p','Loading available Offices…',{role:'status'});
    label.append(select);section.append(label,message);container.insertBefore(section,container.firstChild);
    const current=()=>{
        const values=new URLSearchParams(document.defaultView?.location.hash?.replace(/^#/u,'')??'').getAll('office');
        return {value:values.length===1?values[0]:'',invalid:values.length>0&&(values.length!==1||!values[0])};
    };
    const refresh=async()=>{
        let state;
        try{state=await capabilities.readLocalInstallation();}
        catch{state={status:'unavailable'};}
        const options=Array.isArray(state?.officeOptions)?state.officeOptions:[];
        const names=getOfficeDisplayNames(options),selection=current(),selected=selection.value;
        select.replaceChildren();
        const general=/** @type {HTMLOptionElement} */ (pageNode(document,'option','All Offices (Desk-wide)'));general.value='';select.append(general);
        options.forEach((/** @type {any} */ item,/** @type {number} */ index)=>{
            const option=/** @type {HTMLOptionElement} */ (pageNode(document,'option',item.officeDisplayName||names[index]));
            option.value=item.office;select.append(option);
        });
        const known=options.some((/** @type {any} */ item)=>item.office===selected);
        const unresolved=selection.invalid||Boolean(selected&&!known);
        if(unresolved){
            const unknown=/** @type {HTMLOptionElement} */ (pageNode(document,'option','Unknown Office selection'));unknown.value='__unknown_office__';select.append(unknown);
        }
        select.value=known?selected:unresolved?'__unknown_office__':'';
        select.disabled=state?.status==='initializing';
        if(state?.status==='initializing')message.textContent='The local Desk Runtime is loading.';
        else if(state?.failure==='local-data-projection')message.textContent=options.length
            ?'Office choices are available from the saved local state, but other Desk data could not be projected. Refresh to retry the unavailable view.'
            :'The local Desk view could not be projected and no Office choices are available.';
        else if(state?.status!=='available'&&state?.scope!=='office')message.textContent='Office choices are unavailable from the active Desk Runtime Owner.';
        else if(selection.invalid)message.textContent='The Office selection in this link is empty or malformed. Choose an available Office or return to the Desk-wide view.';
        else if(selected&&!known)message.textContent=options.length?'The Office in this link is unknown to this Desk. Choose an available Office or return to the Desk-wide view.':'The Office in this link is unknown, and this Desk has no available Office choices.';
        else if(!options.length)message.textContent='No Office relationships are saved for this Desk. The Desk-wide view remains available.';
        else message.textContent=selected?'Showing Desk-wide context and details for the selected Office.':'Showing all locally known Offices.';
    };
    select.addEventListener('change',()=>{
        const view=document.defaultView;if(!view)return;
        if(beforeSelectionChange()===false){void refresh();return;}
        const params=new URLSearchParams(view.location.hash.replace(/^#/u,''));params.delete('office');
        if(select.value)params.set('office',select.value);
        const hash=params.toString();view.history.replaceState(null,'',`${view.location.pathname}${view.location.search}${hash?`#${hash}`:''}`);
        officeContextSelectionChanged(view.location.hash);onSelectionChange();void refresh();
    });
    return Object.freeze({refresh});
}
