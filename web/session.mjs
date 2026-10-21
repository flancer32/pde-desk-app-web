import {deskHandshake as session} from './desk-core.mjs';
import {createIdentity} from './identity.mjs';
import {adapters, initialGrants} from './application.mjs';
export async function deskHandshake(options) {
    return session({...options, identity: await createIdentity(), adapters, initialGrants: options.initialGrants ?? initialGrants});
}
