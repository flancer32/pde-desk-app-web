// Bounded artifact harness for this application's assigned group, not a distributed test service.
import {mkdtemp, readFile, writeFile, rm, mkdir, cp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync, spawnSync} from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
const lane = process.argv[2] === 'full' ? 'full' : 'smoke';
const dir = await mkdtemp(join(tmpdir(), 'pde-group-'));
const env = {...process.env}; delete env.npm_config_allow_scripts;
const run = (cmd, args, cwd = dir) => execFileSync(cmd, args, {cwd, env, encoding: 'utf8', stdio: 'pipe'});
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'));
const revision = run('git', ['rev-parse', 'HEAD'], root).trim();
const revisions = Object.fromEntries(Object.entries(lock.packages).filter(([key]) => /^node_modules\/@flancer32\/pde-/.test(key)).map(([key, value]) => [key.slice(13), value.resolved]));
const report = {owner: manifest.name, revision, command: lane === 'full' ? 'npm run verify:group' : 'npm run smoke',
    scope: manifest.pdeVerification[lane], dependencies: revisions,
    worktreeDirty: Boolean(run('git', ['status', '--porcelain'], root).trim()), startedAt: new Date().toISOString(), result: 'failed'};
try {
    const pack = path => JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', dir], path))[0];
    const own = pack(root), overrides = {};
    report.ownerArtifactIntegrity = own.integrity;
    report.dependencyArtifacts = {};
    const installedLock = JSON.parse(await readFile(join(root, 'node_modules/.package-lock.json'), 'utf8'));
    for (const key of Object.keys(lock.packages)) {
        if (!/^node_modules\/@flancer32\/pde-/.test(key)) continue;
        if (installedLock.packages[key]?.resolved !== lock.packages[key].resolved) throw Error('Installed dependency differs from committed lock: ' + key);
        const artifact = pack(join(root, key));
        if (overrides[artifact.name]) throw Error('Multiple first-party revisions need an explicit group baseline: ' + artifact.name);
        report.dependencyArtifacts[artifact.name] = {resolved: lock.packages[key].resolved, integrity: artifact.integrity};
        overrides[artifact.name] = 'file:' + join(dir, artifact.filename);
    }
    const testNames = Object.keys(manifest.devDependencies ?? {}).filter(name => name.startsWith('@flancer32/pde-'));
    const dependencies = Object.fromEntries(testNames.map(name => [name, overrides[name]]));
    for (const name of testNames) overrides[name] = '$' + name;
    await writeFile(join(dir, 'package.json'), JSON.stringify({name: 'pde-group-consumer', private: true, type: 'module', overrides, dependencies}));
    run('npm', ['install', '--offline', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', join(dir, own.filename), '@teqfw/di@2.11.0']);
    await cp(join(root, 'test/group'), join(dir, 'test/group'), {recursive: true});
    for (const folder of ['test/support', 'test/integration/host']) {
        try {await cp(join(root, folder), join(dir, folder), {recursive: true});}
        catch (error) {if (error.code !== 'ENOENT') throw error;}
    }
    try {await cp(join(root, 'test/Composition.mjs'), join(dir, 'test/Composition.mjs'));}
    catch (error) {if (error.code !== 'ENOENT') throw error;}
    const args = ['--test', '--test-isolation=none'];
    if (lane === 'smoke') args.push('--test-name-pattern', manifest.pdeVerification.smokePattern);
    args.push('test/group/*.test.mjs');
    const result = spawnSync(process.execPath, args, {cwd: dir, env, encoding: 'utf8'});
    process.stdout.write(result.stdout ?? ''); process.stderr.write(result.stderr ?? '');
    report.testCommand = [process.execPath, ...args]; report.exitCode = result.status;
    report.summary = (result.stdout ?? '').split('\n').filter(line => /(?:tests|pass|fail|skipped) \d+/.test(line));
    if (!/(?:tests )([1-9]\d*)/.test(result.stdout ?? '')) throw Error('No group scenarios executed');
    if (result.error || result.status !== 0) throw Error('Installed-artifact group verification failed');
    report.result = 'passed';
} finally {
    report.finishedAt = new Date().toISOString();
    await mkdir(join(root, 'var/verification'), {recursive: true});
    await writeFile(join(root, `var/verification/${lane}.json`), JSON.stringify(report, null, 2) + '\n');
    await rm(dir, {recursive: true, force: true});
    console.log(`Compatibility report: var/verification/${lane}.json`);
}
