/** Resolve the presentation that owns a Runtime request port. */
/** @param {Map<string,{port:MessagePort}>} clients @param {string|null} clientId @param {MessagePort} port */
export function requireConnectedClient(clients, clientId, port) {
    const client = typeof clientId === 'string' ? clients.get(clientId) : null;
    if (!client || client.port !== port) throw Error('Desk Runtime client is not connected');
    return client;
}
