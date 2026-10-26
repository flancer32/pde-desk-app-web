import test from 'node:test';
import http from 'node:http';
import assert from 'node:assert/strict';
import {startDesk} from '../../lib/host.mjs';
test('independent Desk delivery keeps exact assets, foreign Host/method rejection and narrow CSP', async t => {
    const host = await startDesk({config: {officeOrigin: 'http://127.0.0.1:8080'}});
    t.after(() => host.close());
    const page = await fetch(host.origin);
    assert.equal(page.status, 200); assert.match(await page.text(), /PDE v3 browser Desk/);
    assert.ok(page.headers.get('content-security-policy').includes('frame-ancestors http://127.0.0.1:8080'));
    assert.equal(page.headers.get('access-control-allow-origin'), null); assert.equal(page.headers.get('set-cookie'), null);
    assert.equal((await fetch(host.origin + '/vendor/Codec.mjs')).status, 200);
    assert.equal((await fetch(host.origin + '/vendor/NotAllowed.mjs')).status, 404);
    assert.equal((await fetch(host.origin + '/../../package.json')).status, 404);
    assert.equal((await fetch(host.origin, {method: 'POST'})).status, 403);
    const rejected = await new Promise((resolve, reject) => {
        http.get(host.origin, {headers: {Host: 'foreign.example'}}, response => {
            response.resume(); response.on('end', () => resolve(response.statusCode));
        }).on('error', reject);
    });
    assert.equal(rejected, 403);
});
