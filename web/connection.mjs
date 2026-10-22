// Public connection inputs are local browser configuration, never server-owned identity or Trust.
const storageKey = 'pde.desk.connections.v1';
export function qualifyConnection(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).sort().join(',') !== 'account,gateJwk,office,officeOrigin') throw Error('Expected Office origin, Account, Office and public Gate JWK');
    const origin = new URL(value.officeOrigin);
    if (origin.protocol !== 'https:' || origin.origin !== value.officeOrigin || origin.username || origin.password) throw Error('Use an exact HTTPS Office origin');
    const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
    if (!uuid.test(value.account) || !uuid.test(value.office)) throw Error('Account and Office must be UUIDs');
    const key = value.gateJwk;
    if (!key || key.kty !== 'OKP' || key.crv !== 'Ed25519' || !/^[A-Za-z0-9_-]{43}$/.test(key.x) || Object.hasOwn(key, 'd')) throw Error('Supply only an Ed25519 public Gate JWK');
    return {officeOrigin: origin.origin, account: value.account, office: value.office, gateJwk: {kty: 'OKP', crv: 'Ed25519', x: key.x}};
}
export function savedConnections(storage) {
    const value = JSON.parse(storage.getItem(storageKey) ?? '[]');
    if (!Array.isArray(value) || value.length > 32) throw Error('Invalid local Desk connection configuration');
    return value.map(qualifyConnection);
}
export function saveConnection(storage, value) {
    const connection = qualifyConnection(value);
    const values = savedConnections(storage).filter(item => !(item.officeOrigin === connection.officeOrigin && item.account === connection.account && item.office === connection.office));
    if (values.length >= 32) throw Error('Connection limit reached');
    storage.setItem(storageKey, JSON.stringify([...values, connection]));
    return connection;
}
export async function selectConnection({window, document}) {
    const status = document.querySelector('#status');
    const values = savedConnections(window.localStorage);
    if (window.parent !== window) {
        // A referrer selects only already configured public context. The channel still checks exact source/origin.
        const origin = document.referrer ? new URL(document.referrer).origin : null;
        const candidates = values.filter(value => value.officeOrigin === origin);
        if (candidates.length === 1) return candidates[0];
        if (!candidates.length) throw Error('Open this Desk directly to configure the Office, then explicitly reconnect from Office. An exact Office referrer is required.');
        status.textContent = 'Choose the configured Account and Office for this document. This grants no Trust.';
        const selection = document.createElement('div');
        document.body.prepend(selection);
        return await new Promise(resolve => {
            for (const value of candidates) {
                const button = document.createElement('button');
                button.textContent = `Account ${value.account}; Office ${value.office}`;
                button.addEventListener('click', () => {selection.remove(); resolve(value);}, {once: true});
                selection.append(button);
            }
        });
    }
    status.textContent = 'Configure an Office in this browser. Configuration grants no Trust or execution authority.';
    document.querySelector('#local').textContent = 'Installation identity initializes when the configured Office connects.';
    const form = document.createElement('form');
    for (const [name, labelText] of [['officeOrigin', 'Office HTTPS origin'], ['account', 'Account UUID'], ['office', 'Office UUID'], ['gateJwk', 'Gate public JWK JSON']]) {
        const label = document.createElement('label');
        label.textContent = labelText + ' ';
        const input = document.createElement(name === 'gateJwk' ? 'textarea' : 'input');
        input.name = name; input.required = true;
        label.append(input); form.append(label, document.createElement('br'));
    }
    const save = document.createElement('button');
    save.type = 'submit'; save.textContent = 'Save Office connection in this browser'; form.append(save);
    const notice = document.createElement('p');
    notice.textContent = `${values.length} configured connection(s). Installation keys and Mount Trust remain owned by Desk Core/RT.`;
    document.body.prepend(form, notice);
    form.addEventListener('submit', event => {
        event.preventDefault();
        try {
            const data = new window.FormData(form);
            saveConnection(window.localStorage, {officeOrigin: data.get('officeOrigin'), account: data.get('account'), office: data.get('office'), gateJwk: JSON.parse(data.get('gateJwk'))});
            status.textContent = 'Saved locally. Return to the configured Office and explicitly reconnect. No Trust was granted.';
            form.reset();
        } catch (error) {status.textContent = 'Configuration rejected: ' + error.message;}
    });
    // A standalone configuration document does not create an operational Office channel.
    return await new Promise(() => {});
}
