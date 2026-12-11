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

