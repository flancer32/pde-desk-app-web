import {startDelivery} from '../lib/start.mjs';
await startDelivery({application: 'pde-desk-app-web', root: new URL('../', import.meta.url)});
