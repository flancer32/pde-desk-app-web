/** Resolve the presentation that owns a Runtime request port. */
/** @param {Map<string,{port:MessagePort;standalone:boolean}>} clients @param {string|null} clientId @param {MessagePort} port */
export function requireConnectedClient(clients, clientId, port) {
    const client = typeof clientId === 'string' ? clients.get(clientId) : null;
    if (!client || client.port !== port) throw Error('Desk Runtime client is not connected');
    return client;
}

/** Require the active standalone Desk document and its Person confirmation. */
/** @param {{standalone:boolean}} client @param {string} action @param {any} args */
export function requireCommandAuthority(client, action, args) {
    if(action==='readLocalDiagnostics'&&client.standalone!==true)throw Error('Local diagnostics require a standalone Desk document');
    if (!['replaceAdapters','removeOfficeAttachment','approveGateKey','removeGateTrust','resetDeskInstallation','saveLocalPolicy','saveDefaultExposition','removeConsumer'].includes(action)) return;
    if (client.standalone !== true) throw Error('This command requires a standalone Desk document');
    if(['removeOfficeAttachment','approveGateKey','removeGateTrust','resetDeskInstallation','saveDefaultExposition','removeConsumer'].includes(action)&&args?.confirmed!==true)
        throw Error('This command requires Person confirmation');
    if(action==='removeOfficeAttachment'&&(!Number.isSafeInteger(args?.relationshipRevision)||args.relationshipRevision<0))
        throw Error('This command requires the current relationship revision');
}
