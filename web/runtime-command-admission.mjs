/** Resolve the presentation that owns a Runtime request port. */
/** @param {Map<string,{port:MessagePort;standalone:boolean}>} clients @param {string|null} clientId @param {MessagePort} port */
export function requireConnectedClient(clients, clientId, port) {
    const client = typeof clientId === 'string' ? clients.get(clientId) : null;
    if (!client || client.port !== port) throw Error('Desk Runtime client is not connected');
    return client;
}

/** Require the active Desk document's standalone context and its Person confirmation. */
/** @param {{standalone:boolean;trustedPresentation?:boolean}} client @param {string} action @param {any} args */
export function requireCommandAuthority(client, action, args) {
    if (action === 'removeOfficeAttachment') {
        if (client.standalone !== true && client.trustedPresentation !== true)
            throw Error('This command requires a standalone Desk or trusted presentation');
        if (args?.confirmed !== true) throw Error('This command requires Person confirmation');
        if (!Number.isSafeInteger(args?.relationshipRevision) || args.relationshipRevision < 0)
            throw Error('This command requires the current relationship revision');
        return;
    }
    if (!['approveGateKey', 'removeGateTrust', 'resetDeskInstallation'].includes(action)) return;
    if (!client.standalone) throw Error('This command requires a standalone Desk document');
    if (args?.confirmed !== true) throw Error('This command requires Person confirmation');
}
