import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root = fileURLToPath(new URL('../../', import.meta.url));
test('packed consumer resolves public exports without sibling checkouts', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pde-local-consumer-'));
    const env = {...process.env}; delete env.npm_config_allow_scripts;
    const run = (cmd, args, cwd = dir) => execFileSync(cmd, args, {cwd, env, encoding: 'utf8', stdio: 'pipe'});
    try {
        const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
        const pack = path => JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', dir], path))[0];
        const own = pack(root), overrides = {};
        const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'));
        for (const key of Object.keys(lock.packages)) {
            if (!/^node_modules\/@flancer32\/pde-/.test(key)) continue;
            const dependency = pack(join(root, key));
            overrides[dependency.name] = 'file:' + join(dir, dependency.filename);
        }
        await writeFile(join(dir, 'package.json'), JSON.stringify({private: true, type: 'module', overrides}));
        run('npm', ['install', '--offline', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', join(dir, own.filename)]);
        assert.ok(own.files.every(file => !/^(ctx|test|\.agents)\//.test(file.path)));
        const imports = Object.entries(manifest.exports).filter(([, value]) => value.import)
            .filter(([key]) => !key.includes('codec')) // Browser-served Wire composition is exercised through actual assets.
            .map(([key]) => manifest.name + (key === '.' ? '' : key.slice(1)));
        await writeFile(join(dir, 'consumer.mjs'), `for (const name of ${JSON.stringify(imports)}) await import(name);`);
        run(process.execPath, ['consumer.mjs']);
        assert.equal(JSON.parse(await readFile(join(dir, 'node_modules', manifest.name, 'package.json'), 'utf8')).name, manifest.name);
    } finally {await rm(dir, {recursive: true, force: true});}
});
