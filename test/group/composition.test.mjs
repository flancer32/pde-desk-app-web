import test from 'node:test';
import assert from 'node:assert/strict';
import {deskHandshake} from '@flancer32/pde-desk-app-web/session';
import {echo} from '@flancer32/pde-desk-app-web/echo';
import {assetUrls} from '@flancer32/pde-desk-app-web/assets';
import {readFile} from 'node:fs/promises';
test('Desk composition denies without Grant; harmless adapter has no authority', async () => {
    const desk = await deskHandshake({security: {thumbprint: async () => 'fingerprint', snapshotDigest: async () => ({contentHash: 'fixture'})},
        tuple: {account: 'a', office: 'o', desk: 'd'}, limits: {}, sample: () => ({ms: 1, epoch: 'desk', continuous: true})});
    assert.equal(desk.privateExtractable, false); await assert.rejects(desk.invocation('a.b.c'));
    assert.equal(desk.executionCount, 0); assert.deepEqual(echo({text: 'hello'}), {text: 'hello'});
    assert.equal(desk.key, undefined); assert.equal(desk.sign, undefined);
    for (const file of assetUrls().values()) assert.ok((await readFile(file)).length);
});
