import {deskHandshake as session} from './desk-core.mjs';
import {createIdentity} from './identity.mjs';
import {echo} from './echo.mjs';
import {echoDefinition} from './echo-definition.mjs';
export async function deskHandshake(options) {
    return session({...options, identity: await createIdentity(), resource: {definition: echoDefinition, execute: echo}});
}
