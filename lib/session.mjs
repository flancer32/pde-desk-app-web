// Node verification composition is explicitly ephemeral unless an identity capability is injected.
import {deskHandshake as session} from '@flancer32/pde-desk-core/session';
import {createIdentity} from '@flancer32/pde-desk-rt-web/identity';
import {echoAdapter} from './echo.mjs';
export async function deskHandshake(options) {
    return session({...options, identity: options.identity ?? await createIdentity(), adapters: options.adapters ?? [echoAdapter], initialGrants: options.initialGrants ?? ['call']});
}
