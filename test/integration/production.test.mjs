import test from 'node:test';
import http from 'node:http';
import assert from 'node:assert/strict';
import {startProduction} from '../../lib/production-host.mjs';
import {readFile} from 'node:fs/promises';
test('production delivery is independent of Office identity and serves exact release and browser modules', async t => {
    const release = 'a'.repeat(40) + '-1-1';
    const delivery = await startProduction({application: 'pde-desk-echo', release, port: 0, publicOrigin: 'https://desk.example'});
    t.after(() => delivery.close());
    const response = await fetch(delivery.origin);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors https:/);
    assert.deepEqual(await (await fetch(delivery.origin + '/.well-known/pde-release')).json(), {application: 'pde-desk-echo', release});
    for (const url of ['/desk.mjs', '/desk-config.mjs', '/connection.mjs', '/application.mjs', '/vendor/Codec.mjs']) {
        const asset = await fetch(delivery.origin + url);
        assert.equal(asset.status, 200); assert.match(asset.headers.get('content-type'), /javascript/);
    }
    const config = await (await fetch(delivery.origin + '/desk-config.mjs')).text();
    assert.match(config, /export default null/); assert.doesNotMatch(config, /selectConnection/);
    const html = await (await fetch(delivery.origin)).text();
    assert.doesNotMatch(html, /<form|Office HTTPS origin|Account UUID|Office UUID|Gate public JWK JSON/);
    for (const path of ['/config', '/package.json', '/.env', '/node_modules/', '/%2e%2e/package.json']) assert.equal((await fetch(delivery.origin + path)).status, 404);
    assert.equal((await fetch(delivery.origin, {method: 'POST'})).status, 403);
    const rejected = await new Promise((resolve, reject) => {
        http.get(delivery.origin, {headers: {Host: 'evil.example'}}, response => {
            response.resume(); response.on('end', () => resolve(response.statusCode));
        }).on('error', reject);
    });
    assert.equal(rejected, 403);
    assert.equal((await fetch(delivery.origin, {method: 'HEAD'})).status, 200);
    await assert.rejects(startProduction({port: 0, publicOrigin: 'http://desk.example'}), /HTTPS/);
    await assert.rejects(startProduction({host: '0.0.0.0', publicOrigin: 'https://desk.example'}), /loopback/);
});
test('standalone startup has no connection registry, referrer or Office configuration dependency', async () => {
    const source = await readFile(new URL('../../web/desk.mjs', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /pde\.desk\.connections|document\.referrer|desk-config/);
    assert.match(source, /pde-desk-activity:/);
    assert.match(source, /await initializeIdentity\(\)/);
    assert.match(source, /window\.parent === window/);
});
