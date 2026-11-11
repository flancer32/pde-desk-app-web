import Container from '@teqfw/di';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import NamespaceRegistry from '@teqfw/di/node/registry/namespace';

const appRoot = fileURLToPath(new URL('../', import.meta.url));
const rows = await new NamespaceRegistry({fs,path,appRoot}).build();
const namespaces = rows.map(row=>({prefix:row.prefix,target:pathToFileURL(row.dirAbs+path.sep).href,defaultExt:row.ext}));

export const createContainer = ()=>new Container({namespaces});

const container = createContainer();
export const createWire = await container.get('Pde_Wire_Wire__createWire');
