import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {findPackageJSON} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse} from 'acorn';
import Assets from '../../src/Assets.mjs';

/** @type {any} */ const provider = Assets({readFile,path,fileURLToPath,findPackageJSON});
const hostModules=new Set(['/pde/desk/log-policy.mjs','/pde/desk/desk-config.mjs']);

/** @param {string} source @param {string} filename @returns {string[]} */
function localDependencies(source, filename) {
    const tree = parse(source, {ecmaVersion:'latest',sourceType:'module'});
    /** @type {string[]} */ const dependencies = [];
    /** @param {any} node */
    function visit(node) {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'ImportDeclaration' || node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') {
            if (node.source?.type === 'Literal' && typeof node.source.value === 'string') dependencies.push(node.source.value);
        } else if (node.type === 'ImportExpression' && node.source.type === 'Literal' && typeof node.source.value === 'string') {
            dependencies.push(node.source.value);
        } else if (node.type === 'NewExpression' && node.callee.name === 'URL' && node.arguments[0]?.type === 'Literal' &&
            typeof node.arguments[0].value === 'string' && node.arguments[1]?.type === 'MemberExpression' &&
            node.arguments[1].object?.type === 'MetaProperty' && node.arguments[1].property?.name === 'url') {
            if (/\.(?:mjs|js)$/.test(node.arguments[0].value)) dependencies.push(node.arguments[0].value);
        }
        for (const value of Object.values(node)) {
            if (Array.isArray(value)) value.forEach(visit);
            else if (value && typeof value === 'object') visit(value);
        }
    }
    visit(tree);
    return dependencies.filter(specifier => specifier.startsWith('.') || specifier.startsWith('/')).map(specifier => {
        const url = new URL(specifier, `https://desk.test${filename}`);
        return url.pathname;
    });
}

test('every local browser module URL in the shared import graph is delivered', async()=>{
    const assets = await provider.deliveryAssets();
    const roots = ['/pde/desk/desk-entry.mjs','/pde/desk/desk.mjs'];
    for (const root of roots) assert.ok(assets.has(root),`${root} is a published browser entry point`);

    // Walk all explicitly published browser modules so a newly added shared entry point is covered too.
    const pending = [...roots,...[...assets.keys()].filter(url => url.endsWith('.mjs') && !url.startsWith('/web/'))];
    const visited = new Set();
    const staticSources = /** @type {any[]} */ (provider.staticSources({create:(/** @type {any} */ options)=>options}));
    /** @param {string} url */
    async function hasStaticDelivery(url) {
        for (const source of staticSources) {
            if (!url.startsWith(source.prefix)) continue;
            const relative = url.slice(source.prefix.length);
            if (!relative || relative.startsWith('/') || relative.split('/').includes('..')) continue;
            const extension = path.extname(relative);
            if (!Object.hasOwn(source.allow,extension)) continue;
            try {await readFile(path.join(source.root,relative));return true;} catch {}
        }
        return false;
    }
    const logSource=staticSources.find(source=>source.prefix==='/pde/desk/log/');
    assert.ok(logSource,'Desk has a static delivery namespace for the TeqFW Log Provider');
    await readFile(path.join(logSource.root,'Provider.mjs'));
    while (pending.length) {
        const url = pending.pop();
        if (visited.has(url)) continue;
        visited.add(url);
        const asset = assets.get(url);
        assert.ok(asset,`${url} has an HTTP delivery path`);
        for (const importedUrl of localDependencies(asset.body.toString('utf8'),url)) {
            const isDeliveredStatically = !assets.has(importedUrl) && await hasStaticDelivery(importedUrl);
            assert.ok(hostModules.has(importedUrl)||importedUrl === '/own/application.mjs' || assets.has(importedUrl) || isDeliveredStatically,
                `${url} imports unresolved local module URL ${importedUrl}`);
            if (assets.has(importedUrl) && importedUrl.endsWith('.mjs')) pending.push(importedUrl);
        }
    }

    const document = await readFile(new URL('../../tmpl/web/document.html',import.meta.url),'utf8');
    assert.doesNotMatch(document,/<script\b[^>]*type=["']importmap["']/i,'shared Desk HTML does not need an import map for DI');
    const desk = /** @type {any} */ (assets.get('/pde/desk/desk.mjs')).body.toString('utf8');
    assert.match(desk,/import Container from ['"]\/pde\/desk\/di\/esm\.js['"]/,'Desk imports browser DI from its public HTTP module URL');
    assert.ok(assets.has('/pde/desk/di/esm.js'),'the browser DI module remains explicitly delivered');
});
