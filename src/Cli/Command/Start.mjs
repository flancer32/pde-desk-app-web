// @ts-check
/** @namespace Pde_Desk_Web_Cli_Command_Start
 * @description Starts Desk Web delivery under the CLI lifecycle. */
export default class Start {
    /** @param {object} deps
     * @param {any} deps.delivery
     * @param {any} deps.cli
     * @param {any} deps.reader
     * @param {typeof import('node:path')} deps.path
     * @param {typeof import('node:url')} deps.url */
    constructor({delivery, cli, reader, path, url}) {
        return {id:'desk-web:start', summary:'Start Desk Web delivery.', lifetime:'long-running',
            /** @param {any} context */
            async start({signal}) {
                const config = reader.get('PDE_DESK_WEB');
                const running = await delivery.startDelivery({application:'pde-desk-web',
                    root:url.pathToFileURL(path.resolve(cli.applicationRoot) + path.sep),
                    host:config.HOST ?? '127.0.0.2', port:Number(config.PORT ?? 4060),
                    publicOrigin:config.ORIGIN, trustedOfficeOrigins:config.TRUSTED_OFFICE_ORIGINS ? JSON.parse(config.TRUSTED_OFFICE_ORIGINS) : []});
                console.log(`pde-desk-web delivery: ${running.origin}`);
                return {done:new Promise(resolve => {
                    if (signal.aborted) resolve(undefined); else signal.addEventListener('abort',()=>resolve(undefined),{once:true});
                }), stop:()=>running.close()};
            }};
    }
}
export const __deps__ = Object.freeze({default:Object.freeze({
    delivery:'Pde_Desk_Web_Start$', cli:'TeqFw_Cli_Config$', reader:'TeqFw_Cfg_Reader$', path:'node:path', url:'node:url',
})});
