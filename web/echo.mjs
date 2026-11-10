import {echoDefinition} from './echo-definition.mjs';
// Desk-only local behavior. No network invocation or exported signing capability.
/** @param {any} input */
export function echo(input) {
    if (!input || ![Object.prototype, null].includes(Object.getPrototypeOf(input)) ||
        Object.keys(input).length !== 1 || !Object.hasOwn(input, 'text') || typeof input.text !== 'string')
        throw Error('Expected exactly {text: string}');
    return {text: input.text};
}

/** @type {Pde_Desk_Api_ResourceAdapter} */
export const echoAdapter = Object.freeze({operations: [Object.freeze({code: 'call', definition: echoDefinition,
    /** @param {Pde_Desk_Api_JsonValue} args @returns {Pde_Desk_Api_ExecutionResult} */
    execute(args) {
        // Validate before the harmless local Resource behavior; refusal proves nonexecution.
        if (args === null || typeof args !== 'object' || Array.isArray(args) ||
            typeof args.text !== 'string' || Object.keys(args).length !== 1)
            return {outcome: 'not-executed', evidence: {origin: 'desk', effects: 'none', reason: 'Expected exactly {text: string}'}};
        return {outcome: 'execution-success', data: echo(args), evidence: {origin: 'desk', effects: 'none',
            reason: 'Echo returned the supplied text; no external effects'}};
    },
})]});
