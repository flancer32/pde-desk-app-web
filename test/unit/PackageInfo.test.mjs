import test from 'node:test';
import assert from 'node:assert/strict';
import PackageInfo from '../../src/PackageInfo.mjs';

test('identity reports only the owning package', () => {
    const info = new PackageInfo();
    assert.equal(info.getName(), '@flancer32/pde-desk-web');
    assert.deepEqual(Object.keys(info), ['getName']);
});
