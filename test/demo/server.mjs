import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, sep} from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const port = Number(process.env.PORT ?? 4173);
/** @type {Record<string, string>} */
const mime = {'.html':'text/html; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.webp':'image/webp'};
const files = new Map([['/', 'test/demo/index.html'], ['/test/demo/main.mjs', 'test/demo/main.mjs'],
    ['/web/policyEditor.mjs', 'web/policyEditor.mjs'], ['/web/formatTime.mjs', 'web/formatTime.mjs'], ['/web/desk.css', 'web/desk.css'],
    ['/pde/desk/img/bg-light.webp', 'web/assets/img/bg-light.webp'], ['/pde/desk/img/bg-dark.webp', 'web/assets/img/bg-dark.webp']]);
createServer(async (request, response) => {
    const path = files.get(new URL(request.url??'/', 'http://127.0.0.1').pathname);
    if (!path) { response.writeHead(404).end('Not found'); return; }
    const target = resolve(root, path);
    if (!target.startsWith(root + sep)) { response.writeHead(403).end(); return; }
    try {
        const body = await readFile(target);
        response.writeHead(200, {'Content-Type': mime[target.slice(target.lastIndexOf('.'))] ?? 'application/octet-stream'}).end(body);
    } catch (error) { console.error('Demo delivery failed:', error); response.writeHead(500).end('Demo delivery failed'); }
}).listen(port, '127.0.0.1', () => console.log(`Access demo: http://127.0.0.1:${port}/`));
