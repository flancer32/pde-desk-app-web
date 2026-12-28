// @ts-check
/** @namespace Pde_Desk_Web_Csp @description Validates the narrow CSP extensions available to Resource applications. */
/** @returns {Pde_Desk_Web_Csp} */
export default function Csp() {
/** @param {Pde_Desk_Web_ResourceCsp} [resourceCsp={}] @returns {Pde_Desk_Web_ResourceCspSources} */
function resourceSources(resourceCsp = {}) {
    const keys = resourceCsp && typeof resourceCsp === 'object' && !Array.isArray(resourceCsp) ? Reflect.ownKeys(resourceCsp) : [];
    if (!resourceCsp || typeof resourceCsp !== 'object' || Array.isArray(resourceCsp) ||
        ![Object.prototype,null].includes(Object.getPrototypeOf(resourceCsp)) ||
        keys.some(key => typeof key !== 'string' || !['wasmUnsafeEval','connectOrigins','connectWebSocketOrigins','sameOriginFrames'].includes(key)))
        throw Error('Invalid Resource CSP configuration');
    const {wasmUnsafeEval = false, connectOrigins = [], connectWebSocketOrigins = [], sameOriginFrames = false} = resourceCsp;
    if (typeof wasmUnsafeEval !== 'boolean') throw Error('Resource CSP wasmUnsafeEval must be boolean');
    if (typeof sameOriginFrames !== 'boolean') throw Error('Resource CSP sameOriginFrames must be boolean');
    if (!Array.isArray(connectOrigins) || new Set(connectOrigins).size !== connectOrigins.length ||
        connectOrigins.some(value => {
            if (typeof value !== 'string' || value.includes('*')) return true;
            try {
                const parsed = new URL(value);
                return parsed.protocol !== 'https:' || parsed.origin !== value || parsed.username || parsed.password;
            } catch { return true; }
        })) throw Error('Resource CSP origins must be unique exact HTTPS origins');
    if (!Array.isArray(connectWebSocketOrigins) || connectWebSocketOrigins.length > 16 ||
        new Set(connectWebSocketOrigins).size !== connectWebSocketOrigins.length ||
        connectWebSocketOrigins.some(value => {
            if (typeof value !== 'string' || value.includes('*')) return true;
            try {
                const parsed = new URL(value);
                return parsed.protocol !== 'wss:' || parsed.origin !== value || parsed.username || parsed.password;
            } catch { return true; }
        })) throw Error('Resource CSP WebSocket origins must be unique exact wss:// origins');
    return {
        script: wasmUnsafeEval ? "'wasm-unsafe-eval'" : '',
        connect: connectWebSocketOrigins.join(' '),
        connectOrigins: connectOrigins.join(' '),
        frame: sameOriginFrames ? "'self'" : '',
    };
}
return {resourceSources};
}
