// @ts-check
/** Return honest labels for attachment choices, preserving duplicate Office Codes as contextual labels. */
/** @param {readonly any[]} options @returns {string[]} */
export function getOfficeDisplayNames(options) {
    const codes=options.map(option=>[...new Set([
        ...(typeof option.officeName==='string'?[option.officeName]:[]),
        ...(option.officeNames??[]).map((/** @type {any} */ item)=>item.officeName??item.officeCode),
    ].filter((/** @type {any} */ value)=>typeof value==='string'))]);
    return codes.map((names,index)=>{
        if(names.length>1)return `Office ${index+1}`;
        if(names.length===1){
            const collisions=codes.filter(candidate=>candidate.length===1&&candidate[0]===names[0]).length;
            return collisions>1?`${names[0]} · Office ${index+1}`:names[0];
        }
        return `Office name pending metadata · ${index+1}`;
    });
}
