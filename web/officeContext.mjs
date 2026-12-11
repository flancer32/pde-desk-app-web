// @ts-check
/** @namespace Pde_Desk_Web_Browser_officeContext @description Resolves the selected Office context for the browser Desk. */

const OFFICE_UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** @param {{hash?:string;attachments?:any[]}} options */
export function resolveOfficeContext({hash='',attachments=[]}={}) {
    if(typeof hash!=='string'||!Array.isArray(attachments))throw Error('Invalid Desk Office context input');
    const params=new URLSearchParams(hash.startsWith('#')?hash.slice(1):hash),values=params.getAll('office');
    if(values.length===0)return Object.freeze({status:'available',scope:'standalone',office:null,attachment:null});
    if(values.length!==1||!OFFICE_UUID.test(values[0]))
        return Object.freeze({status:'invalid',scope:'office',office:null,attachment:null});
    const office=values[0],attachment=attachments.find(item=>item&&item.office===office)??null;
    return Object.freeze({status:attachment?'available':'unavailable',scope:'office',office,attachment});
}

/** Reload a standalone Desk when its Office selector changes, including while its error screen is mounted.
 * @param {Window} windowObject
 * @param {()=>boolean} [beforeChange]
 */
export function createOfficeContextReloadGuard(windowObject=globalThis.window, beforeChange=()=>true) {
    if(!windowObject?.location||typeof windowObject.addEventListener!=='function')throw Error('Invalid Desk Office context reload dependencies');
    let selectedHash=windowObject.location.hash??'',closed=false;
    const reloadIfChanged=()=>{
        const currentHash=windowObject.location.hash??'';
        if(closed||currentHash===selectedHash)return;
        if(beforeChange()===false){
            windowObject.history.replaceState(null,'',`${windowObject.location.pathname}${windowObject.location.search}${selectedHash}`);
            return;
        }
        selectedHash=currentHash;
        windowObject.location.reload();
    };
    windowObject.addEventListener('hashchange',reloadIfChanged);
    windowObject.addEventListener('popstate',reloadIfChanged);
    return Object.freeze({
        /** @param {string} hash */
        setSelectedHash(hash){if(typeof hash!=='string')throw Error('Office selector hash must be a string');selectedHash=hash;},
        close(){if(closed)return;closed=true;
        windowObject.removeEventListener('hashchange',reloadIfChanged);
        windowObject.removeEventListener('popstate',reloadIfChanged);
    }});
}

