import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root = new URL('../../', import.meta.url);

test('Desk startup and administration do not require legacy raw Monitor elements', async() => {
    const html = await readFile(new URL('web/desk.html', root), 'utf8');
    const startup = await readFile(new URL('web/desk.mjs', root), 'utf8');

    assert.match(html, /href="\/monitor"/);
    assert.doesNotMatch(html, /id="(?:state|refresh)"/);
    assert.match(html, /id="installation"/);
    assert.match(html, /id="public-key"/);

    assert.doesNotMatch(startup, /requiredElement\('(state|refresh)'\)/);
    assert.doesNotMatch(startup, /stateView|state\.attachments|state\.gates|state\.accesses/);
    assert.match(startup, /function renderInstallationDiagnostics\(\)/);
    assert.match(startup, /details\.textContent = application\.desk\.deskId/);
    assert.match(startup, /publicKey\.value = JSON\.stringify\(application\.desk\.publicJwk\)/);
    assert.match(startup, /requiredElement\('trust-gate'\)\.onclick/);
    assert.match(startup, /requiredElement\('policy'\)\.onclick/);
});
