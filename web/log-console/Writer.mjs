// @ts-check

/**
 * @namespace TeqFw_Log_Console_Writer
 * @description Adapts the closed local Desk diagnostics writer to TeqFW Log.
 */

/** Host-composed TeqFW Log Writer retaining only closed, local Desk diagnostic facts. */
export default class Writer {
    /** @param {{createDiagnosticsWriter:Function}} deps */
    constructor({createDiagnosticsWriter}) {
        const writer=createDiagnosticsWriter();
        this.write=writer.write;
        Object.freeze(this);
    }
}

export const __deps__ = Object.freeze({default:Object.freeze({
    createDiagnosticsWriter:'Pde_Desk_Web_Browser_diagnostics__createDiagnosticsWriter',
})});
