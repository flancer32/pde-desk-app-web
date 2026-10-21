import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {startDesk} from '../../lib/host.mjs';
test('application composition supplies only explicit browser assets and has an independent host lifetime', async t => {
    const file = new URL('../../web/application.mjs', import.meta.url);
    const first = await startDesk({config: {officeOrigin: 'http://127.0.0.1:8080'},
        applicationAssets: new Map([['/application.mjs', file]])});
    const second = await startDesk({config: {officeOrigin: 'http://127.0.0.1:8080'}});
    t.after(() => second.close());
    assert.notEqual(first.origin, second.origin);
    assert.equal(await (await fetch(first.origin + '/application.mjs')).text(), await readFile(file, 'utf8'));
    await first.close();
    assert.equal((await fetch(second.origin)).status, 200);
    await assert.rejects(startDesk({config: {officeOrigin: 'http://127.0.0.1:8080'},
        applicationAssets: new Map([['/arbitrary.mjs', file]])}), /Unsupported application asset/);
});
