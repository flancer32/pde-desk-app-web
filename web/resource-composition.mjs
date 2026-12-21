/** Validate the Resource-owned browser composition before Desk startup touches local state. */
/** @param {any} application @param {{presentationRequired?:boolean}} [options] */
export function validateResourceComposition(application,{presentationRequired=true}={}) {
    if (!application || typeof application !== 'object') throw Error('Resource application module is unavailable');
    if (application.missingResourceComposition === true)
        throw Error('Missing Resource composition: provide /own/application.mjs.');
    const {adapters, defaultExposition, presentation} = application;
    if (application.resourceLifecycle !== undefined && typeof application.resourceLifecycle?.start !== 'function')
        throw Error('Resource document lifecycle must provide start().');
    if (!Array.isArray(adapters) || !Array.isArray(defaultExposition) || presentationRequired&&typeof presentation?.mount !== 'function')
        throw Error(presentationRequired?'Resource composition must provide adapters, Default Exposition and presentation.mount.':
            'Resource execution composition must provide adapters and Default Exposition.');
    const operations = new Set();
    for (const adapter of adapters) {
        if (!adapter || typeof adapter !== 'object' || !Array.isArray(adapter.operations))
            throw Error('Resource composition contains an invalid adapter.');
        for (const operation of adapter.operations) {
            const definition = operation?.definition;
            if (!operation || typeof operation.code !== 'string' || !operation.code || !operation.code.isWellFormed() || operations.has(operation.code) ||
                typeof operation.execute !== 'function' || definition?.format !== 'urn:pde:definition:json-schema:1' ||
                typeof definition.document?.description !== 'string' || !definition.document.description ||
                !definition.document.inputSchema || typeof definition.document.inputSchema !== 'object')
                throw Error('Resource composition contains an invalid or duplicate Operation definition.');
            operations.add(operation.code);
        }
    }
    if (new Set(defaultExposition).size !== defaultExposition.length ||
        defaultExposition.some(code => typeof code !== 'string' || !operations.has(code)))
        throw Error('Resource composition contains an invalid Default Exposition.');
    return true;
}

export const __deps__ = Object.freeze({validateResourceComposition:Object.freeze({})});
