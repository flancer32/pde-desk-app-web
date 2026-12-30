// @ts-check

/** Project the canonical Resource operation for UI use.
 * @param {any} operation
 * @returns {{code:string;definition:any;group?:string;description:string;inputSchema:any;outputSchema:any;title?:string;annotations?:any}}
 */
export function projectResourceOperation(operation) {
    const record = (/** @type {any} */ value) => value !== null && typeof value === 'object' && !Array.isArray(value);
    if (!record(operation) || typeof operation.code !== 'string' || !operation.code)
        throw Error('Invalid Resource Operation catalogue');
    const document = operation.definition?.document;
    if (operation.definition?.format !== 'urn:pde:definition:json-schema:1' || !record(document) ||
        typeof document.description !== 'string' || !record(document.inputSchema) ||
        (document.outputSchema !== undefined && document.outputSchema !== null && !record(document.outputSchema)) ||
        (document.title !== undefined && typeof document.title !== 'string') ||
        (document.annotations !== undefined && !record(document.annotations)) ||
        (operation.group !== undefined && typeof operation.group !== 'string'))
        throw Error('Invalid Resource Operation catalogue');
    const outputSchema = document.outputSchema ?? null;
    return {code:operation.code, definition:structuredClone(operation.definition),
        ...(operation.group === undefined ? {} : {group:operation.group}), description:document.description,
        inputSchema:structuredClone(document.inputSchema),outputSchema:outputSchema === null ? null : structuredClone(outputSchema),
        title:document.title,annotations:document.annotations};
}

/** Validate and project a complete canonical catalogue.
 * @param {any} operations
 * @returns {ReturnType<typeof projectResourceOperation>[]}
 */
export function projectResourceOperationCatalog(operations) {
    if (!Array.isArray(operations)) throw Error('Invalid Resource Operation catalogue');
    const projected = operations.map(projectResourceOperation);
    if (new Set(projected.map(item=>item.code)).size !== projected.length)
        throw Error('Invalid Resource Operation catalogue');
    return projected;
}
