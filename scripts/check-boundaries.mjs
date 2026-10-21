import {readdir, readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
async function walk(directory) {
    for (const entry of await readdir(directory, {withFileTypes: true}).catch(error => error.code === 'ENOENT' ? [] : Promise.reject(error))) {
        const file = new URL(entry.name + (entry.isDirectory() ? '/' : ''), directory);
        if (entry.isDirectory()) await walk(file);
        else if (entry.name.endsWith('.mjs')) {
            execFileSync(process.execPath, ['--check', file.pathname]);
            const source = await readFile(file, 'utf8');
            if (manifest.name.endsWith('-core') || manifest.name.includes('-rt-web') || file.pathname.includes('/web/')) {
                assert.doesNotMatch(source, /(?:from\s*|import\s*\()\s*['"]node:/);
            }
            assert.doesNotMatch(source, /(?:from\s*|import\s*\()['"]\.\.\/\.\.\/pde-/);
        }
    }
}
for (const directory of ['src/', 'lib/', 'web/']) await walk(new URL('../' + directory, import.meta.url));
console.log('Owned ESM syntax and platform boundaries verified');
