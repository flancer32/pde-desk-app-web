// Test Composition Root; Node discovery never enters browser source.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import Container from '@teqfw/di';
import NamespaceRegistry from '@teqfw/di/node/registry/namespace';

test('manifest discovery resolves the real package namespace', async () => {
    const appRoot = fileURLToPath(new URL('../../', import.meta.url));
    const mappings = await new NamespaceRegistry({fs, path, appRoot}).build();
    assert.equal(mappings.filter(item => item.prefix === 'Pde_Desk_App_Web_').length, 1);
    const container = new Container({
        namespaces: mappings.map(({prefix, dirAbs, ext}) => ({prefix, target: dirAbs, defaultExt: ext})),
    });
    const info = await container.get('Pde_Desk_App_Web_PackageInfo$');
    assert.equal(info.getName(), '@flancer32/pde-desk-app-web');
    assert.equal(await container.get('Pde_Desk_App_Web_PackageInfo$'), info);
});
