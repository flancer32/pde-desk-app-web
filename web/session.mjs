import {deskHandshake as session} from './desk-core.mjs';
import {initializeIdentity} from './identity.mjs';
import {adapters, initialGrants} from './application.mjs';
export async function deskHandshake(options) {
    const identity = options.identity ?? await initializeIdentity();
    if (options.tuple.desk !== identity.deskUuid) throw Error('Desk tuple must use the installation UUID');
    return session({...options, identity, adapters, initialGrants: options.initialGrants ?? initialGrants});
}
