import test from 'node:test';
import http from 'node:http';
import assert from 'node:assert/strict';
import {startProduction} from '../../lib/production-host.mjs';
import {qualifyConnection, savedConnections, saveConnection} from '../../web/connection.mjs';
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
    assert.match(config, /selectConnection/); assert.doesNotMatch(config, /gateJwk.*:/);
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
test('browser connections retain independent public contexts without creating Trust or private identity', () => {
    const values = new Map();
    const storage = {getItem: key => values.get(key) ?? null, setItem: (key, value) => {values.set(key, value);}};
    const connection = {officeOrigin: 'https://office.example', account: 'a'.repeat(8) + '-aaaa-aaaa-aaaa-' + 'a'.repeat(12), office: 'b'.repeat(8) + '-bbbb-bbbb-bbbb-' + 'b'.repeat(12), gateJwk: {kty: 'OKP', crv: 'Ed25519', x: 'A'.repeat(43)}};
    saveConnection(storage, connection);
    saveConnection(storage, {...connection, officeOrigin: 'https://second.example'});
    saveConnection(storage, connection);
    assert.equal(savedConnections(storage).length, 2);
    for (const value of [{...connection, officeOrigin: 'https://office.example/path'}, {...connection, officeOrigin: 'http://office.example'}, {...connection, account: 'invalid'}, {...connection, desk: 'forbidden'}, {...connection, gateJwk: {...connection.gateJwk, d: 'private'}}]) assert.throws(() => qualifyConnection(value));
    assert.throws(() => savedConnections({getItem: () => 'invalid'}));
    assert.throws(() => saveConnection({getItem: () => null, setItem: () => {throw Error('storage unavailable');}}, connection), /storage unavailable/);
});
