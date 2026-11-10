// Complete fixed Desk-owned Echo surface; no remote executor is installed in I7.2.
const contract = () => ({$schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object',
    properties: {text: {type: 'string'}}, required: ['text'], additionalProperties: false});
export const echoDefinition = Object.freeze({format: 'urn:pde:definition:json-schema:1', document: {
    description: 'Return exactly the supplied text object.', inputSchema: contract(), outputSchema: contract()}});
// Optional local fixture qualification is descriptive and never execution authority.
/** @param {unknown} value */
export function qualifyEcho(value) {
    /** @param {any} a @param {any} b @returns {any} */
    const equal = (a, b) => a === b || a && b && typeof a === 'object' && typeof b === 'object' &&
        Array.isArray(a) === Array.isArray(b) && Object.keys(a).length === Object.keys(b).length &&
        Object.keys(a).every(key => Object.hasOwn(b, key) && equal(a[key], b[key]));
    if (!equal(value, echoDefinition)) throw Object.assign(Error('Unsupported Definition'), {code: 'UNSUPPORTED'});
    return Object.freeze({definition: value, support: 'baseline', issues: Object.freeze([])});
}
