import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {startDesk} from '../lib/host.mjs';

test('standalone browser removes only the chosen Mount without Office', {timeout:60000}, async t => {
    assert.ok(process.env.PDE_PLAYWRIGHT_MODULE && process.env.PDE_CHROMIUM_EXECUTABLE && process.env.PDE_MOUNTS_SOURCE);
    const {chromium} = await import(process.env.PDE_PLAYWRIGHT_MODULE);
    const host = await startDesk({config:{officeOrigin:'https://office.example'}});
    t.after(() => host.close());
    const browser = await chromium.launch({headless:true, executablePath:process.env.PDE_CHROMIUM_EXECUTABLE, args:['--no-sandbox','--no-proxy-server']});
    t.after(() => browser.close());
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on('pageerror', error => console.error('Browser error:', error.message));
    page.on('console', message => {if (message.type() === 'error') console.error('Browser console:', message.text());});
    const mountsSource = await readFile(process.env.PDE_MOUNTS_SOURCE, 'utf8');
    await page.route('**/mounts.mjs', route => route.fulfill({contentType:'text/javascript', body:mountsSource}));
    // Exercise real IndexedDB and UI without manufacturing signed relationship fixtures.
    await page.route('**/application.mjs', route => route.fulfill({contentType:'text/javascript', body:
        'export const adapters = []; export const initialGrants = []; export const presentation = {}; export const qualifyDefinition = () => true;'}));
    await page.route('**/desk-core.mjs', route => route.fulfill({contentType:'text/javascript', body:
        'export const validateRelationship = async ({relationship}) => relationship; export const deskHandshake = async () => { throw Error("unexpected connection"); };'}));
    await page.goto(host.origin + '/settings');
    await page.waitForFunction(() => document.querySelector('#desk-uuid').textContent.length === 36);
    await page.evaluate(async () => {
        const desk = document.querySelector('#desk-uuid').textContent;
        const db = await new Promise((resolve, reject) => {const r = indexedDB.open('pde-desk-mounts', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);});
        await new Promise((resolve, reject) => {const tx = db.transaction('mounts', 'readwrite');
            for (const gate of ['gate-a', 'gate-b']) tx.objectStore('mounts').put({approval:{gate, account:'account', desk}, grants:['call'], snapshot:null}, [gate, 'account', desk]);
            tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);}); db.close();
    });
    await page.reload();
    await page.waitForFunction(() => document.querySelectorAll('#settings-mounts button').length === 2);
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', {name:'Remove Mount for Gate gate-a, Account account'}).click();
    await page.waitForFunction(() => document.querySelector('#settings-mount-result').textContent.includes('removed from this Desk'));
    assert.equal(await page.locator('#settings-mounts button').count(), 1);
    assert.match(await page.locator('#settings-mount-result').textContent(), /Gate-side removal is not confirmed/);
    await page.reload();
    await page.waitForFunction(() => document.querySelectorAll('#settings-mounts button').length === 1);
    assert.match(await page.locator('#settings-mounts').textContent(), /gate-b/);
    assert.doesNotMatch(await page.locator('#settings-mounts').textContent(), /gate-a/);
});
