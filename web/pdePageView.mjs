/** @param {Document} document @param {string} tag @param {string} [text] @param {Record<string,string>} [attrs] */
export function pageNode(document,tag,text,attrs={}) {
    const element=document.createElement(tag);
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
