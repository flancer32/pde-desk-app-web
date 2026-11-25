// @ts-check
/** @namespace Pde_Desk_Web_Application
 * @description Browser host capability composition through public DI contracts. */
/** @param {object} deps
 * @param {Function} deps.createWire
 * @param {Function} deps.createDesk
 * @param {Function} deps.createDeskApplication
 * @param {any} deps.logger
 * @returns {Pde_Desk_Web_ApplicationService} */
export default function Application({createWire, createDesk, createDeskApplication,logger}) {
    return {start(options) {
        return createDeskApplication({...options, wire: createWire({crypto: options.cryptoObject ?? globalThis.crypto}), createDesk,logger});
    }};
}
export const __deps__ = Object.freeze({default: Object.freeze({
    createWire: 'Pde_Wire_Wire__createWire', createDesk: 'Pde_Desk_Core_Desk__createDesk',
    createDeskApplication:'Pde_Desk_Web_Browser_Application__createDeskApplication$$',logger:'TeqFw_Log_Provider$',
})});
