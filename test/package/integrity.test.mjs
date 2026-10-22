import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
test('package identity and publication guard match the approved scaffold', async () => {
    const manifest = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
    assert.equal(manifest.name, '@flancer32/pde-desk-app-web');
    assert.equal(manifest.version, '0.1.0');
    assert.equal(manifest.type, 'module');
    assert.equal(manifest.license, 'Apache-2.0');
    assert.equal(manifest.engines.node, '>=24.0.0');
    assert.equal(manifest.private, true);
    assert.deepEqual(manifest.exports['.'], {types: './types.d.ts'});
    assert.equal(manifest.scripts.start, 'node scripts/start.mjs');
    for (const spec of Object.values(manifest.dependencies ?? {})) assert.match(spec, /^(git\+https:\/\/github.com\/|[0-9])/);
    assert.deepEqual(manifest.teqfw.fw.di.namespaces, [{prefix: 'Pde_Desk_App_Web_', path: './src', ext: '.mjs'}]);


});
