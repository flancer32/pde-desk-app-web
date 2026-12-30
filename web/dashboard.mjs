// @ts-check
import {getOfficeDisplayNames} from './officeLabels.mjs';
import {projectResourceOperationCatalog} from './resourceOperation.mjs';

/**
 * @namespace Pde_Desk_Web_Browser_dashboard
 * @description Builds a bounded local Desk installation reader.
 */

/** Create the bounded, read-only Dashboard view of the current Runtime Owner. */
/** @param {{resolveOfficeContext:(input:{hash:string;attachments:any[]})=>any;
 * getLifecycle:()=>{status:'initializing'|'available'|'initialization-failed'|'another-runtime-owner'|'unavailable'};
 * getApplication:()=>any;getAdapters:()=>any[];hash?:()=>string;now?:()=>string}} deps */
export function createDashboardReader({resolveOfficeContext, getLifecycle, getApplication, getAdapters,
    hash=()=>globalThis.location?.hash??'', now = () => new Date().toISOString()}) {
    /** @param {any} value */
    const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    /** @param {any} value @returns {any} */
    const freezeTree = value => {
        if (value && typeof value === 'object' && !Object.isFrozen(value)) {
            for (const child of Object.values(value)) freezeTree(child);
            Object.freeze(value);
        }
        return value;
    };
    return () => {
        /** @type {any[]} */ let officeOptions=[];
        /** @type {string|undefined} */ let scope;
        const lifecycle = getLifecycle();
        if (lifecycle.status !== 'available')
            return Object.freeze({status:lifecycle.status, source:'browser-runtime', observedAt:now()});
        const application = getApplication();
        if (!application) return Object.freeze({status:'initializing', source:'browser-runtime', observedAt:now()});
        try {
            const state = application.desk.snapshot();
            if (!Array.isArray(state.attachments) || !Array.isArray(state.gates) || !Array.isArray(state.gateOrigins) ||
                !Array.isArray(state.consumers))
                throw Error('Invalid local snapshot');
            const officeContext=resolveOfficeContext({hash:hash(),attachments:state.attachments});
            scope=officeContext.scope;
            officeOptions=state.attachments.map((/** @type {any} */ item)=>{
                const officeNames=(item.officeMetadata??[]).map((/** @type {any} */ metadata)=>({gate:metadata.gate,account:metadata.account,
                    officeName:metadata.officeCode,source:metadata.source,observedAt:metadata.observedAt}));
                const distinctNames=[...new Set(officeNames.map((/** @type {any} */ metadata)=>metadata.officeName))];
                return {office:item.office,desk:item.desk,deskLabel:item.label,
                    officeName:distinctNames.length===1?distinctNames[0]:undefined,officeNames,
                    relationshipRevision:item.relationshipRevision};
            });
            const officeDisplayNames=getOfficeDisplayNames(officeOptions);
            officeOptions.forEach((/** @type {any} */ item,/** @type {number} */ index)=>item.officeDisplayName=officeDisplayNames[index]);
            if(officeContext.status!=='available')return freezeTree({status:'unavailable',scope:'office',office:officeContext.office,
                officeOptions,source:'runtime-owner-local-snapshot',observedAt:now()});
            const attachments=officeContext.scope==='office'?
                state.attachments.filter((/** @type {any} */ item)=>item.office===officeContext.office):state.attachments;
            const scopedConsumers=officeContext.scope==='office'?
                state.consumers.filter((/** @type {any} */ item)=>item.office===officeContext.office):state.consumers;
            const consumerView=(/** @type {any} */ item)=>({office:item.office,
                name:typeof item.consumerMetadata?.name==='string'?item.consumerMetadata.name:null,
                policyCount:Array.isArray(item.policy)?item.policy.length:null});
            const publicKey = /** @param {any} key */ key => key && key.kty === 'OKP' && key.crv === 'Ed25519' && typeof key.x === 'string'
                ? Object.freeze({kty:key.kty, crv:key.crv, x:key.x}) : null;
            /** @type {any[]} */ const activePolicies = scopedConsumers.filter((/** @type {any} */ record) => record.removed === false);
            // Adapters provide canonical definition wrappers; malformed catalogues stay visible.
            const operations = projectResourceOperationCatalog(getAdapters().flatMap((/** @type {any} */ adapter) => {
                if (!record(adapter) || !Array.isArray(adapter.operations)) throw Error('Invalid Resource Operation catalogue');
                return adapter.operations;
            })).map(({code,description,inputSchema,outputSchema})=>
                ({code,description,inputSchema,outputSchema}));
            return freezeTree({
                status:'available', scope:officeContext.scope, office:officeContext.office,
                source:'runtime-owner-local-snapshot', observedAt:now(),
                officeOptions,
                deskAttachments:state.attachments.map((/** @type {any} */ item) => ({office:item.office,desk:item.desk,label:item.label,origin:item.origin??null,
                    relationshipRevision:item.relationshipRevision,defaultExposition:[...(item.defaultExposition??[])],fingerprint:item.officeFingerprint??null,
                    publicKey:publicKey(item.officePublicJwk)})),
                deskPolicies:{activeEntries:state.consumers.filter((/** @type {any} */ record)=>record.removed===false).length,
                    configuredOperationAssignments:state.consumers.filter((/** @type {any} */ record)=>record.removed===false)
                        .reduce((sum,record)=>sum+record.policy.length,0)},
                deskConsumers:state.consumers.filter((/** @type {any} */ record)=>record.removed===false).map(consumerView),
                installation:{id:application.desk.deskId, publicKey:publicKey(application.desk.publicJwk)},
                attachments:attachments.map((/** @type {any} */ item) => ({
                    office:item.office, desk:item.desk, label:item.label, origin:item.origin ?? null,
                    relationshipRevision:item.relationshipRevision, defaultExposition:[...(item.defaultExposition??[])], fingerprint:item.officeFingerprint ?? null,
                    publicKey:publicKey(item.officePublicJwk),
                })),
                trustedGates:state.gates.map((/** @type {any} */ item) => {
                    const origins=state.gateOrigins.filter((/** @type {any} */ mapping)=>mapping.gate===item.gate).map((/** @type {any} */ mapping)=>mapping.origin);
                    return {origin:origins.length?origins.join(', '):'Not recorded',id:item.gate,fingerprint:item.gate,publicKey:publicKey(item.publicJwk)};
                }),
                policies:{
                    activeEntries:activePolicies.length,
                    removedEntries:scopedConsumers.length - activePolicies.length,
                    configuredOperationAssignments:activePolicies.reduce((sum, record) => sum + record.policy.length, 0),
                },
                consumers:scopedConsumers.filter((/** @type {any} */ record)=>record.removed===false).map(consumerView),
                operationCatalogSource:'application-adapters',
                operations,
                observations:{
                    sessions:'unavailable', consumers:'unavailable', invocations:'unavailable',
                },
            });
        } catch (error) {
            const failure=error instanceof Error && error.message === 'Invalid Resource Operation catalogue'
                ? 'invalid-operation-catalogue' : 'local-data-projection';
            return Object.freeze({status:'unavailable',failure,scope,officeOptions,source:'browser-runtime',observedAt:now()});
        }
    };
}
