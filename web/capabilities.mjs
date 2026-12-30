// @ts-check
import {getOfficeDisplayNames} from './officeLabels.mjs';
import {projectResourceOperationCatalog} from './resourceOperation.mjs';

/**
 * @namespace Pde_Desk_Web_Browser_capabilities
 * @description Provides bounded browser capabilities to Resource presentations.
 */

/**
 * Build the bounded capabilities used by standard PDE pages.
 * @param {{createDashboardReader:Function;getAdminAvailability:Function;mountPolicyEditorView:Function;
 * mountDeskDiagnostics:Function;resolveOfficeContext:Function;
 * getLifecycle:()=>any;getApplication:()=>any;getAdapters:()=>any[];
 * windowObject:Window}} deps
 */
export function createDeskCapabilities({createDashboardReader, getAdminAvailability, mountPolicyEditorView,
    mountDeskDiagnostics, resolveOfficeContext, getLifecycle, getApplication, getAdapters, windowObject}) {
    const readLocal = createDashboardReader({resolveOfficeContext,getLifecycle, getApplication, getAdapters});

    /** Request the Person's approval for a validated Office attachment candidate. @param {any} request */
    const requestOfficeAttachmentApproval = async ({office, desk, origin, publicJwk, continuity}) => {
        const digest = new Uint8Array(await windowObject.crypto.subtle.digest('SHA-256',
            new TextEncoder().encode(publicJwk.x)));
        const fingerprint = [...digest.slice(0, 8)].map(byte => byte.toString(16).padStart(2, '0')).join(':');
        return windowObject.confirm(`Attach this Desk as ${desk} to Office ${office} at ${origin}?\nOffice key: ${fingerprint}\nKey continuity: ${continuity}`);
    };

    const requireRuntimeOwner = () => {
        const application = getApplication();
        if (getLifecycle().status !== 'available' || !application?.desk || typeof application.desk.deskId !== 'string')
            throw Error('The Desk Runtime Owner is unavailable');
        return application;
    };

    const requireStandaloneOwner = () => {
        const application = requireRuntimeOwner();
        if (windowObject.parent !== windowObject) throw Error('Open this Desk directly to administer its local state');
        requireAvailableOfficeContext(application);
        return application;
    };

    /** @param {any} application */
    const requireAvailableOfficeContext = application => {
        const selection=resolveOfficeContext({hash:windowObject.location?.hash??'',attachments:application.desk.snapshot().attachments});
        if(selection.status!=='available')throw Error('The selected Office context is unavailable');
        return selection;
    };

    /** Read this standalone Desk SharedWorker's bounded, volatile diagnostic collection. */
    const readLocalDiagnostics=async()=>{
        requireStandaloneOwner();
        try {
            const result=await getApplication().desk.readDiagnostics();
            return result?.status==='available'||result?.status==='empty'?result:
                Object.freeze({status:'unavailable',scope:'effective-sharedworker-partition',records:Object.freeze([])});
        } catch {return Object.freeze({status:'unavailable',scope:'effective-sharedworker-partition',records:Object.freeze([])});}
    };

    /** Mount local diagnostics under a Resource-owned advanced settings surface. @param {{container:HTMLElement;document:Document}} input */
    const mountDiagnostics=({container,document})=>{
        requireStandaloneOwner();
        return mountDeskDiagnostics({container,document,readDiagnostics:readLocalDiagnostics});
    };

    /** @param {any} application @param {string} office */
    const requireSelectedOffice= (application,office)=>{
        const selection=requireAvailableOfficeContext(application);
        if(selection.scope==='office'&&selection.office!==office)throw Error('The selected Office context does not match this relationship');
    };

    /** @param {JsonWebKey} value @returns {JsonWebKey} */
    const publicGateKey = value => {
        if (!value || value.kty !== 'OKP' || value.crv !== 'Ed25519' || typeof value.x !== 'string' || !value.x || value.d !== undefined)
            throw Error('A public Ed25519 Gate key is required');
        return Object.freeze({kty:'OKP', crv:'Ed25519', x:value.x});
    };

    /** Approve a public Gate key after explicit Person confirmation. @param {{publicJwk:JsonWebKey}} input */
    const approveGateKey = async ({publicJwk}) => {
        requireStandaloneOwner();
        const key = publicGateKey(publicJwk);
        if (!windowObject.confirm('Approve this independently verified Gate public key?'))
            return Object.freeze({status:'cancelled'});
        const gate = await getApplication().desk.trustGate(key,{confirmed:true});
        return Object.freeze({status:'approved', gate});
    };

    /** Remove one verified Gate identity from this standalone Desk installation. @param {{gate:string}} input */
    const removeGateTrust = async ({gate}) => {
        const application=requireStandaloneOwner();
        if(typeof gate!=='string'||!gate)throw Error('A Gate identity is required');
        const trusted=application.desk.snapshot().gates.find((/** @type {any} */ item)=>item.gate===gate);
        if(!trusted)throw Error('Gate identity is no longer trusted by this Desk');
        if(!windowObject.confirm(`Remove Gate ${gate} from this Desk? This blocks automatic trust recovery and deactivates its local Consumer Access records.`))
            return Object.freeze({status:'cancelled'});
        await application.desk.removeGate(gate);
        return Object.freeze({status:'removed',gate});
    };

    /** Revoke one Office attachment from the active Desk Runtime Owner after explicit Person confirmation. @param {{office:string;relationshipRevision:number;origin?:string;publicJwk?:JsonWebKey}} input */
    const removeOfficeAttachment = async ({office,relationshipRevision,origin,publicJwk}) => {
        const application = requireRuntimeOwner();
        if (typeof office !== 'string' || !office) throw Error('An Office identity is required');
        const attachment = application.desk.snapshot().attachments.find((/** @type {any} */ item) => item.office === office);
        if (!attachment) throw Error('Office attachment is no longer present on this Desk');
        requireSelectedOffice(application,office);
        if (!Number.isSafeInteger(relationshipRevision) || attachment.relationshipRevision !== relationshipRevision)
            throw Error('Office attachment relationship changed; refresh before revoking it');
        if (!windowObject.confirm(`Remove Office ${office} at ${origin ?? attachment.origin ?? 'unknown origin'} from this Desk? This revokes the local Office relationship and its Consumer Access records.\nOffice key: ${JSON.stringify(publicJwk ?? attachment.officePublicJwk ?? null)}`))
            return Object.freeze({status:'cancelled'});
        await application.desk.detach(office,{expectedRelationshipRevision:relationshipRevision});
        return Object.freeze({status:'removed', office, relationshipRevision});
    };

    /** Save one Policy only when the selected Consumer still has the expected Policy.
     * @param {{context:any;expectedPolicy:string[];operationCodes:string[];expectedRelationshipRevision?:number}} input */
    const saveLocalPolicy = async ({context, expectedPolicy, operationCodes, expectedRelationshipRevision}) => {
        const application = requireStandaloneOwner();
        if (context?.deskId !== application.desk.deskId) throw Error('The selected Policy belongs to another Desk');
        requireSelectedOffice(application,context.office);
        await application.desk.updateConsumerPolicy(context, expectedPolicy, operationCodes, expectedRelationshipRevision);
        return Object.freeze({status:'saved', operationCodes:Object.freeze([...operationCodes])});
    };

    /** Save one Office-owned Default Exposition after explicit review. */
    /** @param {{office:string;expected:string[];codes:string[];expectedRelationshipRevision:number}} input */
    const saveDefaultExposition = async({office,expected,codes,expectedRelationshipRevision})=>{
        const application=requireStandaloneOwner();
        if(typeof office!=='string'||!office||!Array.isArray(expected)||!Array.isArray(codes))throw Error('Invalid Default Exposition');
        requireSelectedOffice(application,office);
        const attachment=application.desk.snapshot().attachments.find((/** @type {any} */ item)=>item.office===office);
        if(!attachment||attachment.relationshipRevision!==expectedRelationshipRevision||
            JSON.stringify([...(attachment.defaultExposition??[])].sort())!==JSON.stringify([...expected].sort()))
            throw Error('Default Exposition changed');
        if(!windowObject.confirm('Save Default Exposition for the selected Office? This affects newly initialized Consumer Policies only.'))
            return Object.freeze({status:'cancelled'});
        await application.desk.setDefaultExposition(office,codes,expected,expectedRelationshipRevision);
        return Object.freeze({status:'saved',office,defaultExposition:Object.freeze([...codes])});
    };

    /** Delete this standalone Desk installation after closing its owner. Resource storage is not touched. */
    const resetDeskInstallation = async ({onBlocked = () => {}} = {}) => {
        const application = requireStandaloneOwner();
        if (!windowObject.confirm('Reset PDE data for this Desk? This removes its identity, Office relationships, Gate trust, Consumer Access and Policies. Resource data is not part of this Desk reset.'))
            return Object.freeze({status:'cancelled'});
        if (typeof application.resetDeskInstallation !== 'function') throw Error('Desk installation reset is unavailable');

        await application.resetDeskInstallation({onBlocked});
        if(typeof windowObject.location.replace==='function')windowObject.location.replace(windowObject.location.pathname);
        else windowObject.location.reload();
        return Object.freeze({status:'reset'});
    };

    /** Mount Desk Web's replaceable Policy editor inside a Resource-owned Settings view.
     * @param {{container:HTMLElement;document:Document;operationNotes?:Record<string,string>;operationLabels?:Record<string,string>;
     * operationGroups?:Record<string,string>;operationEffects?:Record<string,string>;scopeDescription?:string;includeDefaultPolicy?:boolean;groupOperations?:boolean;
     * effectsDescription?:string;reviewWarning?:string}} input */
    const mountPolicyEditor = ({container, document, operationNotes = {}, operationLabels = {}, operationGroups = {}, operationEffects = {},
        scopeDescription, effectsDescription, reviewWarning, includeDefaultPolicy=false, groupOperations=false}) => {
        requireRuntimeOwner();
        const getOperations = () => getAdapters().flatMap((/** @type {any} */ adapter) => {
            if (!adapter || !Array.isArray(adapter.operations)) throw Error('Invalid Resource Operation catalogue');
            return projectResourceOperationCatalog(adapter.operations).map(operation => ({
                code:operation.code,
                label:operationLabels[operation.code] ?? operation.title ?? operation.code,
                purpose:operation.description,
                inputSchema:operation.inputSchema,
                outputSchema:operation.outputSchema,
                group:operationGroups[operation.code] ?? operation.group ?? (operation.annotations?.readOnlyHint===true?'read':
                    operation.annotations?.readOnlyHint===false?'write':undefined),
                effect:operationEffects[operation.code],
                description:operation.description,
            }));
        });
        const editor=mountPolicyEditorView({container, document, operations:getOperations(), operationNotes, scopeDescription, effectsDescription, reviewWarning, groupOperations,
            listPolicies:() => {
                const application = requireRuntimeOwner();
                const snapshot=application.desk.snapshot(),policies = application.desk.listConsumerPolicies();
                const gateLabels=new Map();
                for(const item of snapshot.gateOrigins??[]){
                    if(typeof item?.gate!=='string'||typeof item?.origin!=='string')continue;
                    const origins=gateLabels.get(item.gate)??new Set();origins.add(item.origin);gateLabels.set(item.gate,origins);
                }
                const gateLabel=/** @param {string} gate @returns {string|undefined} */ gate=>{
                    const origins=[...(gateLabels.get(gate)??[])];return origins.length?origins.join(', '):undefined;
                };
                const officeLabelOptions=snapshot.attachments.map((/** @type {any} */ attachment)=>({
                    officeNames:(attachment.officeMetadata??[]).map((/** @type {any} */ metadata)=>({officeName:metadata.officeCode})),
                }));
                const officeDisplayNames=getOfficeDisplayNames(officeLabelOptions);
                const officeDisplayByRelationship=new Map(snapshot.attachments.map((/** @type {any} */ attachment,/** @type {number} */ index)=>[
                    JSON.stringify([attachment.office,attachment.desk]),officeDisplayNames[index]]));
                if (policies.some((/** @type {any} */ policy) => policy.context.deskId !== application.desk.deskId))
                    throw Error('Desk Core returned a Policy for another Desk');
                const selection=requireAvailableOfficeContext(application);
                const scopedPolicies=selection.scope==='office'?policies.filter((/** @type {any} */ policy)=>policy.context.office===selection.office):policies;
                const consumers=scopedPolicies.map((/** @type {any} */ policy)=>({...policy,kind:'consumer',
                    gateLabel:gateLabel(policy.context.gate),
                    officeDisplayName:officeDisplayByRelationship.get(JSON.stringify([policy.context.office,policy.context.desk])),
                    relationshipRevision:snapshot.attachments.find((/** @type {any} */ attachment)=>attachment.office===policy.context.office&&
                        attachment.desk===policy.context.desk)?.relationshipRevision}));
                if(!includeDefaultPolicy)return consumers;
                const attachments=selection.scope==='office'?snapshot.attachments.filter((/** @type {any} */ item)=>item.office===selection.office):snapshot.attachments;
                const defaults=attachments.map((/** @type {any} */ attachment)=>{
                    const officeMetadata=(attachment.officeMetadata??[]).map((/** @type {any} */ metadata)=>({...metadata,gateLabel:gateLabel(metadata.gate)}));
                    const officeNames=[...new Set(officeMetadata.map((/** @type {any} */ metadata)=>metadata.officeCode))];
                    return {kind:'default',context:{deskId:application.desk.deskId,office:attachment.office},
                        deskLabel:attachment.label,officeName:officeNames.length===1?officeNames[0]:undefined,
                        officeDisplayName:officeDisplayByRelationship.get(JSON.stringify([attachment.office,attachment.desk])),
                        officeNames:officeMetadata,
                        relationshipRevision:attachment.relationshipRevision,policy:[...(attachment.defaultExposition??[])]};
                });
                return [...defaults,...consumers];
            },
            /** @param {{record?:any;context:any;expected:string[];codes:string[]}} input */
            savePolicy:async ({record,context, expected, codes}) => {
                if(record?.kind==='default'){
                    const application=requireRuntimeOwner();
                    if(record.context?.deskId!==application.desk.deskId||record.context?.deskId!==context?.deskId||
                        record.context?.office!==context?.office)
                        throw Error('Reviewed Default Policy target changed');
                    const saved=await saveDefaultExposition({office:context.office,expected,codes,
                        expectedRelationshipRevision:record.relationshipRevision});
                    return saved.status==='saved'?Object.freeze({status:'saved',operationCodes:saved.defaultExposition}):saved;
                }
                if(record&& (record.context?.deskId!==context?.deskId||record.context?.office!==context?.office||
                    record.context?.consumer!==context?.consumer||record.context?.gate!==context?.gate||record.context?.account!==context?.account||
                    record.context?.desk!==context?.desk||!Number.isSafeInteger(record.relationshipRevision)))
                    throw Error('Reviewed Consumer Policy target changed');
                return saveLocalPolicy({context, expectedPolicy:expected, operationCodes:codes,
                    expectedRelationshipRevision:record?.relationshipRevision});
            },
            confirmRemoval:()=>windowObject.confirm('Remove the selected local Consumer relationship from this Desk? Gate may still retain its authority.'),
            /** @param {any} context */
            removePolicy:async context=>{
                const application=requireRuntimeOwner();
                if(context?.deskId!==application.desk.deskId) throw Error('The selected Consumer belongs to another Desk');
                requireSelectedOffice(application,context.office);
                await application.desk.removeConsumer(context,{confirmed:true});
            },
        });
        return Object.freeze({...editor,replaceOperations(){const operations=getOperations();editor.replaceOperations(operations);return operations.length;}});
    };

    const adminAvailability = () => getAdminAvailability({
        lifecycle:getLifecycle().status,
        actionsReady:true,
        standalone:windowObject.parent === windowObject,
    });

    return Object.freeze({
        readLocalInstallation:readLocal,
        readLocalDiagnostics,
        mountDiagnostics,
        requestOfficeAttachmentApproval,
        approveGateKey,
        removeGateTrust,
        removeOfficeAttachment,
        saveLocalPolicy,
        saveDefaultExposition,
        resetDeskInstallation,
        mountPolicyEditor,
        getAdminAvailability:adminAvailability,
    });
}
