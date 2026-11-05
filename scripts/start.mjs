import Container from '@teqfw/di';
const container = new Container({namespaces:[{prefix:'Pde_Desk_Web_',target:new URL('../src/',import.meta.url).href,defaultExt:'.mjs'}]});
const {startDelivery} = await container.get('Pde_Desk_Web_Start$');
await startDelivery({application:'pde-desk-web', root:new URL('../',import.meta.url)});
