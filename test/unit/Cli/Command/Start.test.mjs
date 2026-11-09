import test from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';
import * as url from 'node:url';
import Start from '../../../../src/Cli/Command/Start.mjs';

test('CLI command passes CFG settings to delivery and returns its shutdown', async () => {
    /** @type {any} */
    let received;
    let closed = 0;
    const command = /** @type {any} */ (new Start({delivery:{async startDelivery(/** @type {any} */ input) {received = input; return {origin:'http://localhost', async close() {closed++;}};}},
        cli:{applicationRoot:'/app'}, reader:{get(/** @type {string} */ name) {assert.equal(name,'PDE_DESK_WEB'); return {ORIGIN:'https://desk.test', TRUSTED_OFFICE_ORIGINS:'["https://office.test"]'};}},
        path, url}));
    const controller = new AbortController();
    const lifetime = await command.start({signal:controller.signal});
    assert.deepEqual(received, {application:'pde-desk-web', root:new URL('file:///app/'), host:'127.0.0.2', port:4060,
        publicOrigin:'https://desk.test', trustedOfficeOrigins:['https://office.test']});
    controller.abort();
    await lifetime.done;
    await lifetime.stop();
    assert.equal(closed, 1);
});
