import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

test('CLI serves configured Desk assets and shuts down on SIGTERM', {timeout:15000}, async () => {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const child = spawn(process.execPath, ['node_modules/.bin/teq', 'desk-web:start'], {
        cwd:root, env:{...process.env, PDE_DESK_WEB__HOST:'127.0.0.1', PDE_DESK_WEB__PORT:'0',
            PDE_DESK_WEB__ORIGIN:'https://desk.test', PDE_DESK_WEB__TRUSTED_OFFICE_ORIGINS:'["https://office.test"]'},
        stdio:['ignore','pipe','pipe'],
    });
    let output = '';
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stderr.on('data', data => {output += data;});
    const exited = once(child, 'exit');
    try {
        const origin = await new Promise((resolve, reject) => {
            child.stdout.on('data', data => {
                output += data;
                const match = output.match(/pde-desk-web delivery: (http:\/\/[^\s]+)/);
                if (match) resolve(match[1]);
            });
            child.once('error', reject);
            child.once('exit', () => reject(new Error(`CLI exited before listening: ${output}`)));
        });
        const response = await fetch(`${origin}/desk-config.mjs`);
        assert.equal(response.status, 200);
        assert.match(await response.text(), /https:\/\/office\.test/);
        assert.match(response.headers.get('content-security-policy') ?? '', /frame-ancestors https:\/\/office\.test/);
        const entry = await fetch(`${origin}/`);
        assert.equal(entry.status, 200);
        assert.match(await entry.text(), /importmap/);
        child.kill('SIGTERM');
        const [code, signal] = await exited;
        assert.equal(signal, null);
        assert.equal(code, 143, output);
        await assert.rejects(fetch(`${origin}/`));
    } finally {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
});
