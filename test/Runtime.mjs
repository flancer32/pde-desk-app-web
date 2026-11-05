import Container from '@teqfw/di';
const container = new Container({namespaces:[
    {prefix:'Pde_Desk_Web_',target:new URL('../src/',import.meta.url).href,defaultExt:'.mjs'},
    {prefix:'Pde_Wire_',target:new URL('../node_modules/@flancer32/pde-wire/src/',import.meta.url).href,defaultExt:'.mjs'},
]});
export const createWire = await container.get('Pde_Wire_Wire__createWire');
