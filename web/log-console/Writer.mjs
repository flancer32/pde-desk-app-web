import {createDiagnosticsWriter} from '../diagnostics.mjs';

/** Host-composed TeqFW Log Writer retaining only closed, local Desk diagnostic facts. */
export default class Writer {
    constructor() {
        const writer=createDiagnosticsWriter();
        this.write=writer.write;
        Object.freeze(this);
    }
}
