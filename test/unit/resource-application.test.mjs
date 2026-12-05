import test from 'node:test';
import assert from 'node:assert/strict';
import {adapters, defaultExposition, missingResourceComposition, presentation} from '../../web/resource-application.mjs';

test('missing Resource composition fails explicitly instead of providing an Echo fallback', () => {
    assert.deepEqual(adapters, []);
    assert.deepEqual(defaultExposition, []);
    assert.equal(missingResourceComposition, true);
    const mount=/** @type {any} */ (presentation.mount);
    assert.throws(() => mount({}), /Missing Resource composition: provide \/own\/application\.mjs/);
});
