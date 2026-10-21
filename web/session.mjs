import {deskHandshake as session} from './desk-core.mjs';
import {createIdentity} from './identity.mjs';
import {echoAdapter} from './echo.mjs';
export async function deskHandshake(options) {
    return session({...options, identity: await createIdentity(), adapters: [echoAdapter], initialGrants: options.initialGrants ?? ['call']});
}
