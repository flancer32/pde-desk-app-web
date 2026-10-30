// @ts-check
/** @namespace Pde_Desk_Web_Application
 * @description Browser host capability composition through public DI contracts. */
/** @param {object} deps
 * @param {Pde_Desk_Web_WireModule} deps.wireModule
 * @param {Pde_Desk_Web_DeskModule} deps.deskModule
 * @param {Pde_Desk_Web_ApplicationModule} deps.applicationModule
 * @returns {Pde_Desk_Web_ApplicationService} */
export default function Application({wireModule, deskModule, applicationModule}) {
    return {start(options) {
        return applicationModule.createDeskApplication({...options, wire: wireModule.createWire({crypto: options.cryptoObject ?? globalThis.crypto}),
            createDesk: deskModule.createDesk});
    }};
}
export const __deps__ = Object.freeze({default: Object.freeze({
    wireModule: 'npm:@flancer32/pde-wire', deskModule: 'npm:@flancer32/pde-desk-core',
    applicationModule:'npm:@flancer32/pde-desk-web',
})});
