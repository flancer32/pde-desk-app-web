// Desk-only local behavior. No network invocation or exported signing capability.
export function echo(input) {
    if (!input || ![Object.prototype, null].includes(Object.getPrototypeOf(input)) ||
        Object.keys(input).length !== 1 || !Object.hasOwn(input, 'text') || typeof input.text !== 'string')
        throw Error('Expected exactly {text: string}');
    return {text: input.text};
}
