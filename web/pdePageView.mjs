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
/** @param {{document:Document;state:any;officeContextSelectionChanged?:(hash:string)=>void;onSelect:()=>void}} options */
export function mountOfficeRecoverySelector({document,state,officeContextSelectionChanged=()=>{},onSelect}) {
    if(state?.scope!=='office')return null;
    const wrapper=pageNode(document,'div',undefined,{class:'pde-office-recovery'});
    wrapper.append(pageNode(document,'p','The selected Office is not confirmed as an attachment to this Desk. Choose a saved Office to continue.'));
    const label=pageNode(document,'label','Choose a saved Office');
    const select=/** @type {HTMLSelectElement} */ (pageNode(document,'select',undefined,{'aria-label':'Choose a saved Office'}));
    const placeholder=/** @type {HTMLOptionElement} */ (pageNode(document,'option','Choose a saved Office'));
    placeholder.value='';select.append(placeholder);
    const options=state.officeOptions??[];
    const names=getOfficeDisplayNames(options);
    options.forEach((/** @type {any} */ item,/** @type {number} */ index)=>{
        const option=/** @type {HTMLOptionElement} */ (pageNode(document,'option',item.officeDisplayName||names[index]));
        option.value=item.office;select.append(option);
    });
    select.disabled=options.length===0;
    select.addEventListener('change',()=>{
        const view=document.defaultView;
        if(!view||!select.value)return;
        const params=new URLSearchParams(view.location.hash.replace(/^#/u,''));
        params.delete('office');params.set('office',select.value);
        view.history.replaceState(null,'',`${view.location.pathname}${view.location.search}#${params.toString()}`);
        officeContextSelectionChanged(view.location.hash);
        onSelect();
    });
    label.append(select);wrapper.append(label);
    return wrapper;
}
