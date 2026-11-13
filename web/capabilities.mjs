import {createDashboardReader} from './dashboard.mjs';
import {getAdminAvailability} from './admin-availability.mjs';
import {renderResourceSettingsMount} from './resource-settings-mount.mjs';

/**
 * Build the bounded capabilities a Resource presentation may use.
 * @param {{getLifecycle:()=>any;getApplication:()=>any;getAdapters:()=>any[];getPresentationWindow:()=>any;
 * trustedOfficeOrigins:string[];windowObject:Window;presentation:any;getPresentation:()=>any;settingsState:{mounted:boolean;mounting:boolean}}} deps
 */
export function createDeskCapabilities({getLifecycle, getApplication, getAdapters, getPresentationWindow,
    trustedOfficeOrigins, windowObject, presentation, getPresentation, settingsState}) {
    const readLocal = createDashboardReader({getLifecycle, getApplication, getAdapters});

    /** Request the Person's approval for a validated Office attachment candidate. @param {any} request */
    const requestOfficeAttachmentApproval = async ({office, desk, origin, publicJwk, continuity}) => {
        const digest = new Uint8Array(await windowObject.crypto.subtle.digest('SHA-256',
            new TextEncoder().encode(publicJwk.x)));
        const fingerprint = [...digest.slice(0, 8)].map(byte => byte.toString(16).padStart(2, '0')).join(':');
        return windowObject.confirm(`Attach this Desk as ${desk} to Office ${office} at ${origin}?\nOffice key: ${fingerprint}\nKey continuity: ${continuity}`);
    };

    const requireStandaloneOwner = () => {
        if (getLifecycle().status !== 'available' || !getApplication())
            throw Error('The Desk Runtime Owner is unavailable');
        if (windowObject.parent !== windowObject) throw Error('Open this Desk directly to administer its local state');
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
        const gate = await getApplication().desk.trustGate(key);
        return Object.freeze({status:'approved', gate});
    };

    /** Save a local Policy using Core validation and persistence. @param {{context:any;operationCodes:string[]}} input */
    const saveLocalPolicy = async ({context, operationCodes}) => {
        requireStandaloneOwner();
        await getApplication().desk.setPolicy(context, operationCodes);
        return Object.freeze({status:'saved'});
    };

    /** Reset only an eligible embedded Presentation channel. @returns {boolean} */
    const resetPresentationChannel = () => {
        const view = getPresentationWindow();
        const eligible = windowObject.parent !== windowObject && view?.documentToken && trustedOfficeOrigins.length > 0;
        if (!eligible) return false;
        return view.renewChannel() === true;
    };

    /** Mount only the Resource's declared settings integration. @param {{container:HTMLElement;document:Document}} input */
    const mountResourceSettings = ({container, document}) => renderResourceSettingsMount({
        state:settingsState,
        container,
        document,
        settings:presentation?.settings,
        input:{
            operations:getAdapters().flatMap(adapter => adapter.operations.map(operation =>
                ({code:operation.code, definition:operation.definition}))),
            observations:{source:'unavailable', observedAt:'', window:'', certainty:'unavailable', entries:[]},
        },
        settingsReady:() => getPresentation()?.settingsReady?.(),
    });

    const adminAvailability = () => getAdminAvailability({
        lifecycle:getLifecycle().status,
        actionsReady:true,
        standalone:windowObject.parent === windowObject,
        presentationEligible:Boolean(windowObject.parent !== windowObject && getPresentationWindow()?.documentToken &&
            trustedOfficeOrigins.length),
    });

    return Object.freeze({
        readLocalInstallation:readLocal,
        requestOfficeAttachmentApproval,
        approveGateKey,
        saveLocalPolicy,
        resetPresentationChannel,
        mountResourceSettings,
        getAdminAvailability:adminAvailability,
    });
}
