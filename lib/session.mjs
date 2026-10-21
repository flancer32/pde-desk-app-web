import {deskHandshake as session} from '@flancer32/pde-desk-core/session';
import {createIdentity} from '@flancer32/pde-desk-rt-web/identity';
import {echo} from './echo.mjs';
import {echoDefinition} from './echo-definition.mjs';
// Existing one-operation development profile, not the future generic adapter registration API.
export async function deskHandshake(options) {
    return session({...options, identity: await createIdentity(), resource: {definition: echoDefinition, execute: echo}});
}
