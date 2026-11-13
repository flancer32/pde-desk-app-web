import test from 'node:test';
import assert from 'node:assert/strict';
import {adapters, defaultExposition, missingResourceComposition, presentation} from '../../web/resource-application.mjs';

test('missing Resource composition fails explicitly instead of providing an Echo fallback', () => {
    assert.deepEqual(adapters, []);
    assert.deepEqual(defaultExposition, []);
    assert.equal(missingResourceComposition, true);
    assert.throws(() => presentation.mount(), /Missing Resource composition: provide \/resource-application\.mjs/);
});
