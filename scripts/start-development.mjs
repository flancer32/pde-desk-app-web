import {startDesk} from '../lib/host.mjs';
const [officeOrigin, account, office, gateKey, port = '0'] = process.argv.slice(2);
if (!officeOrigin || !account || !office || !gateKey) throw Error('Usage: npm run start:dev -- <officeOrigin> <account> <office> <gateJwkJson> [port]');
const delivery = await startDesk({port: Number(port), config: {officeOrigin, account, office, gateJwk: JSON.parse(gateKey)}});
console.log(delivery.origin);
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {void delivery.close();});
