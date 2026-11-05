import {readdir, readFile} from 'node:fs/promises';
import {resolve, extname} from 'node:path';
import {parse} from 'acorn';

const root = resolve(process.argv[2] ?? 'src');
const errors = [];
async function scan(path) {
    for (const entry of await readdir(path, {withFileTypes:true})) {
        const file = resolve(path, entry.name);
        if (entry.isDirectory() && entry.name !== 'node_modules') await scan(file);
        else if (entry.isFile() && ['.js','.mjs','.cjs'].includes(extname(entry.name))) {
            let tree;
            try {tree = parse(await readFile(file, 'utf8'), {ecmaVersion:'latest',sourceType:'module',locations:true});}
            catch (error) {errors.push(`${file}: ${error.message}`); continue;}
            function visit(node) {
                if (!node || typeof node !== 'object') return;
                if (node.type === 'ImportDeclaration' || node.type === 'ImportExpression' ||
                    ((node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') && node.source)) {
                    errors.push(`${file}:${node.loc.start.line}:${node.loc.start.column + 1}: module imports and re-exports are forbidden in src`);
                }
                for (const [key, value] of Object.entries(node)) {
                    if (key === 'loc') continue;
                    if (Array.isArray(value)) value.forEach(visit);
                    else if (value && typeof value === 'object') visit(value);
                }
            }
            visit(tree);
        }
    }
}
await scan(root);
if (errors.length) {console.error(errors.join('\n')); process.exitCode = 1;}
else console.log(`No module imports or re-exports in ${root}`);
