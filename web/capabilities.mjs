// @ts-check

/**
 * @namespace Pde_Desk_Web_Browser_capabilities
 * @description Provides bounded browser capabilities to Resource presentations.
 */

/**
 * Build the bounded capabilities a Resource presentation may use.
 * @param {{createDashboardReader:Function;getAdminAvailability:Function;mountPolicyEditorView:Function;
 * mountDeskDiagnostics:Function;renderResourceSettingsMount:Function;resolveOfficeContext:Function;
 * getLifecycle:()=>any;getApplication:()=>any;getAdapters:()=>any[];
 * windowObject:Window;presentation:any;getPresentation:()=>any;settingsState:{mounted:boolean;mounting:boolean}}} deps
 */
export function createDeskCapabilities({createDashboardReader, getAdminAvailability, mountPolicyEditorView,
    mountDeskDiagnostics, renderResourceSettingsMount, resolveOfficeContext, getLifecycle, getApplication, getAdapters,
    windowObject, presentation, getPresentation, settingsState}) {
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
        return application;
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
        const selection=resolveOfficeContext({search:windowObject.location?.search??'',attachments:application.desk.snapshot().attachments});
        if(selection.status!=='available')throw Error('The selected Office context is unavailable');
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
     * @param {{context:any;expectedPolicy:string[];operationCodes:string[]}} input */
    const saveLocalPolicy = async ({context, expectedPolicy, operationCodes}) => {
        const application = requireStandaloneOwner();
        if (context?.deskId !== application.desk.deskId) throw Error('The selected Policy belongs to another Desk');
        requireSelectedOffice(application,context.office);
        await application.desk.updateConsumerPolicy(context, expectedPolicy, operationCodes);
        return Object.freeze({status:'saved', operationCodes:Object.freeze([...operationCodes])});
    };

    /** Delete this standalone Desk installation after closing its owner. Resource storage is not touched. */
    const resetDeskInstallation = async ({onBlocked = () => {}} = {}) => {
        const application = requireStandaloneOwner();
        if (!windowObject.confirm('Reset PDE data for this Desk? This removes its identity, Office relationships, Gate trust, Consumer Access and Policies. Telegram account settings and session are stored separately and will remain.'))
            return Object.freeze({status:'cancelled'});
        if (typeof application.resetDeskInstallation !== 'function') throw Error('Desk installation reset is unavailable');

        await application.resetDeskInstallation({onBlocked});
        windowObject.location.reload();
        return Object.freeze({status:'reset'});
    };

    /** Mount Desk Web's replaceable Policy editor inside a Resource-owned Settings view.
     * @param {{container:HTMLElement;document:Document;operationNotes?:Record<string,string>;operationLabels?:Record<string,string>;
     * operationGroups?:Record<string,string>;operationEffects?:Record<string,string>}} input */
    const mountPolicyEditor = ({container, document, operationNotes = {}, operationLabels = {}, operationGroups = {}, operationEffects = {}}) => {
        requireRuntimeOwner();
        const operations = getAdapters().flatMap((/** @type {any} */ adapter) => adapter.operations.map((/** @type {any} */ operation) => ({
            code:operation.code,
            label:operationLabels[operation.code] ?? operation.definition.document.title,
            group:operationGroups[operation.code],
            effect:operationEffects[operation.code],
            description:operation.definition.document.description,
        })));
        return mountPolicyEditorView({container, document, operations, operationNotes,
            listPolicies:() => {
                const application = requireRuntimeOwner();
                const policies = application.desk.listConsumerPolicies();
                if (policies.some((/** @type {any} */ policy) => policy.context.deskId !== application.desk.deskId))
                    throw Error('Desk Core returned a Policy for another Desk');
                const selection=resolveOfficeContext({search:windowObject.location?.search??'',attachments:application.desk.snapshot().attachments});
                if(selection.status!=='available')throw Error('The selected Office context is unavailable');
                return selection.scope==='office'?policies.filter((/** @type {any} */ policy)=>policy.context.office===selection.office):policies;
            },
            /** @param {{context:any;expected:string[];codes:string[]}} input */
            savePolicy:async ({context, expected, codes}) => {
                return saveLocalPolicy({context, expectedPolicy:expected, operationCodes:codes});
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
    };

    /** Mount only the Resource's declared settings integration. @param {{container:HTMLElement;document:Document}} input */
    const mountResourceSettings = ({container, document}) => renderResourceSettingsMount({
        state:settingsState,
        container,
        document,
        settings:presentation?.settings,
        input:{
            operations:getAdapters().flatMap((/** @type {any} */ adapter) => adapter.operations.map((/** @type {any} */ operation) =>
                ({code:operation.code, definition:operation.definition}))),
            observations:{source:'unavailable', observedAt:'', window:'', certainty:'unavailable', entries:[]},
        },
        settingsReady:() => getPresentation()?.settingsReady?.(),
    });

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
        resetDeskInstallation,
        mountPolicyEditor,
        mountResourceSettings,
        getAdminAvailability:adminAvailability,
    });
}
