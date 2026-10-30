import {startDelivery} from '../src/Start.mjs';
await startDelivery({application:'pde-desk-web', root:new URL('../',import.meta.url)});
