// Explicit Chromium qualification of packed browser assets, with no sibling source imports.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';

test('Chromium: standalone installation and Office-initiated discovery without registration', {timeout: 120000}, async t => {
    assert.ok(process.env.PDE_PLAYWRIGHT_MODULE && process.env.PDE_CHROMIUM_EXECUTABLE && process.env.PDE_OFFICE_APP_ARTIFACT,
        'Set explicit Playwright, Chromium and packed Office App artifact paths');
    const {chromium} = await import(process.env.PDE_PLAYWRIGHT_MODULE);
    const root = fileURLToPath(new URL('../', import.meta.url));
    const directory = await mkdtemp(join(tmpdir(), 'echo-d3-browser-'));
    t.after(() => rm(directory, {recursive: true, force: true}));
    const env = {...process.env}; delete env.npm_config_allow_scripts;
    const run = (cmd, args, cwd = directory) => execFileSync(cmd, args, {cwd, env, encoding: 'utf8', stdio: 'pipe'});
    const pack = path => JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', directory], path))[0];
    const own = pack(root), overrides = {};
    const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'));
    for (const key of Object.keys(lock.packages).filter(key => /^node_modules\/@flancer32\/pde-/.test(key))) {
        const artifact = pack(join(root, key)); overrides[artifact.name] = 'file:' + join(directory, artifact.filename);
    }
    await writeFile(join(directory, 'package.json'), JSON.stringify({private: true, type: 'module', overrides}));
    run('npm', ['install', '--offline', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', join(directory, own.filename)]);
    const {startDesk} = await import(new URL('./node_modules/@flancer32/pde-desk-app-web/lib/host.mjs', 'file:' + directory + '/'));
    const officeModule = run('tar', ['-xOf', process.env.PDE_OFFICE_APP_ARTIFACT, 'package/web/installation-channel.mjs']);
    let deskOrigin;
    const office = http.createServer(async (req, res) => {
        if (req.url === '/browser-codec.mjs' || req.url.startsWith('/vendor/')) {
            const asset = await fetch(deskOrigin + req.url);
            res.writeHead(asset.status, {'Content-Type': 'text/javascript'}); res.end(await asset.text()); return;
        }
        res.setHeader('Content-Type', req.url === '/installation-channel.mjs' ? 'text/javascript' : 'text/html');
        res.end(req.url === '/installation-channel.mjs' ? officeModule : `<!doctype html><iframe id="desk" referrerpolicy="no-referrer"></iframe><script type="module">
import {channel} from '/installation-channel.mjs';
import {qualify} from '/browser-codec.mjs';
const frame = document.querySelector('iframe');
window.sent = []; window.messages = []; window.claim = null; window.endpoint = null;
frame.addEventListener('load', () => {
    window.claim = null;
    endpoint?.invalidate();
    window.endpoint = channel({role:'office', peerOrigin:${JSON.stringify(deskOrigin)}, peerWindow:frame.contentWindow,
        tuple:{account:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',office:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',desk:null},
        qualify,
        send:(bytes, origin)=>{window.sent.push(JSON.parse(bytes));frame.contentWindow.postMessage(bytes, origin);}, identified:desk=>window.claim=desk,
        received:jws=>window.messages.push(jws)});
    endpoint.start();
});
window.addEventListener('message', event=>endpoint?.accept(event));
frame.src=${JSON.stringify(deskOrigin)};
</script>`);
    });
    await new Promise(resolve => office.listen(0, '127.0.0.1', resolve));
    t.after(() => {office.closeAllConnections(); office.close();});
    const officeOrigin = 'http://127.0.0.1:' + office.address().port;
    const applicationAssets = new Map();
    let resourceArtifactSha256 = null;
    if (process.env.PDE_ECHO_ARTIFACT) {
        const bytes = await readFile(process.env.PDE_ECHO_ARTIFACT);
        resourceArtifactSha256 = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
        for (const name of ['application', 'resource', 'definition']) {
            const path = join(directory, name + '.mjs');
            await writeFile(path, run('tar', ['-xOf', process.env.PDE_ECHO_ARTIFACT, 'package/v3/' + name + '.mjs']));
            applicationAssets.set('/' + name + '.mjs', pathToFileURL(path));
        }
    }
    const desk = await startDesk({config: {officeOrigin}, applicationAssets}); deskOrigin = desk.origin;
    t.after(() => desk.close());
    const browser = await chromium.launch({headless: true, executablePath: process.env.PDE_CHROMIUM_EXECUTABLE, args:['--no-sandbox','--no-proxy-server']});
    t.after(() => browser.close());
    const context = await browser.newContext();
    const standalone = await context.newPage();
    await standalone.goto(deskOrigin);
    await standalone.waitForFunction(() => document.querySelector('#desk-uuid').textContent.length === 36);
    const uuid = await standalone.locator('#desk-uuid').textContent();
    assert.equal(await standalone.locator('form').count(), 0);
    assert.match(await standalone.locator('#status').textContent(), /no active Office connection/);
    assert.equal(await standalone.locator('#approve').isDisabled(), true);
    // Even corrupt legacy registration data cannot affect installation startup.
    await standalone.evaluate(() => localStorage.setItem('pde.desk.connections.v1', '{broken legacy data'));
    await standalone.reload();
    await standalone.waitForFunction(() => document.querySelector('#desk-uuid').textContent.length === 36);
    assert.equal(await standalone.locator('#desk-uuid').textContent(), uuid);
    await standalone.close(); // one active document per installation
    const page = await context.newPage(); await page.goto(officeOrigin);
    await page.waitForFunction(() => window.claim !== null);
    let frame = page.frames().find(frame => frame.url().startsWith(deskOrigin));
    assert.equal(await page.evaluate(() => window.claim), uuid);
    assert.equal(await frame.evaluate(() => document.referrer), '');
    assert.equal(await frame.locator('#approve').isDisabled(), true);
    assert.equal(await frame.locator('#mount-approve').isDisabled(), true);
    assert.equal(await frame.locator('form').count(), 0);
    const gatePair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
    const privateJwk = await crypto.subtle.exportKey('jwk', gatePair.privateKey);
    const publicJwk = await crypto.subtle.exportKey('jwk', gatePair.publicKey);
    const gateKey = {kty: 'OKP', crv: 'Ed25519', x: publicJwk.x};
    const account = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const officeUuid = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const clock = () => page.evaluate(() => Math.floor(performance.now()));
    const sign = (frame, message) => frame.evaluate(async ({message, privateJwk, gateKey}) => {
        const {security, limits} = await import('/browser-security.mjs');
        const key = await crypto.subtle.importKey('jwk', privateJwk, 'Ed25519', false, ['sign']);
        return security.signLogical({message, key, publicJwk: gateKey, limits});
    }, {message, privateJwk, gateKey});
    const thumbprint = jwk => frame.evaluate(async jwk => (await import('/browser-security.mjs')).security.thumbprint({publicJwk: jwk}), jwk);
    const gateFingerprint = await thumbprint(gateKey);
    const deskKey = JSON.parse(await frame.locator('#public-key').inputValue());
    const deskFingerprint = await thumbprint(deskKey);
    const send = compact => page.evaluate(compact => endpoint.forward(compact), compact);
    const messageAt = async (frame, index) => {
        await page.waitForFunction(index => messages.length > index, index);
        const compact = await page.evaluate(index => messages[index], index);
        return frame.evaluate(async ({compact, publicJwk}) => {
            const {security, limits} = await import('/browser-security.mjs');
            const record = await security.verifySignature({compact, publicJwk, limits});
            return {message: record.message, hash: record.messageHash};
        }, {compact, publicJwk: deskKey});
    };
    const hash = (frame, compact) => frame.evaluate(async compact => {
        const {security, limits} = await import('/browser-security.mjs'); return security.compactHash({compact, limits});
    }, compact);
    const nonce = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
    const establish = async (frame, retained = null) => {
        const attempt = nonce();
        const hello = await sign(frame, {kind:'session.hello', lv:1, gate:gateFingerprint, account, desk:uuid,
            attempt, mode:retained ? 'existing' : 'new', establishment:retained ? null : nonce(), g1Ms:await clock(),
            priorAuthorization:retained?.authorization ?? null, gateKey, deskKey:retained ? deskFingerprint : null, gateNonce:nonce()});
        await send(hello);
        if (!retained) {
            await frame.waitForFunction(() => !document.querySelector('#approve').disabled);
            assert.equal(await frame.locator('#mount-approve').isDisabled(), true);
            assert.equal(await page.evaluate(() => messages.length), 0);
            await frame.locator('#approve').click();
        }
        const challenge = await messageAt(frame, 0);
        assert.equal(challenge.message.kind, 'session.challenge');
        await send(await sign(frame, {kind:'session.confirm',lv:1,gate:gateFingerprint,account,desk:uuid,attempt,
            helloHash:await hash(frame, hello),challengeHash:challenge.hash,g4Ms:await clock()}));
        if (retained) {
            const snapshot = await messageAt(frame, 1);
            assert.equal(snapshot.message.kind, 'snapshot.publish');
            assert.equal(await frame.locator('#approve').isDisabled(), true);
            assert.equal(await frame.locator('#mount-approve').isDisabled(), true);
            return {approval:retained, session:snapshot.message.session};
        }
        await frame.waitForFunction(() => !document.querySelector('#mount-approve').disabled);
        await frame.locator('#mount-approve').click();
        const approval = JSON.parse(await frame.locator('#mount-facts').inputValue());
        await frame.locator('#acceptance').click();
        const acceptance = await messageAt(frame, 1);
        assert.equal(acceptance.message.kind, 'trust.acceptance');
        await frame.locator('#publish').click();
        assert.equal((await messageAt(frame, 2)).message.kind, 'snapshot.publish');
        return {approval, session:acceptance.message.session};
    };
    // A verified proposal interrupted before approval is never retained authority.
    await send(await sign(frame, {kind:'session.hello',lv:1,gate:gateFingerprint,account,desk:uuid,attempt:nonce(),mode:'new',
        establishment:nonce(),g1Ms:await clock(),priorAuthorization:null,gateKey,deskKey:null,gateNonce:nonce()}));
    await frame.waitForFunction(() => !document.querySelector('#approve').disabled);
    await page.reload(); await page.waitForFunction(() => window.claim !== null);
    frame = page.frames().find(frame => frame.url().startsWith(deskOrigin));
    assert.equal(await frame.locator('#approve').isDisabled(), true);
    assert.equal(await frame.locator('#mount-approve').isDisabled(), true);
    assert.equal(await page.evaluate(() => messages.length), 0);
    const initial = await establish(frame);
    const invoke = async (frame, session, authorization, seq) => send(await sign(frame, {
        kind:'invocation.request',lv:1,gate:gateFingerprint,account,desk:uuid,session,authorization,seq,
        invocation:crypto.randomUUID(),route:{office:officeUuid,attempt:nonce()},operation:'call',
        operator:{id:crypto.randomUUID()},startMs:await clock(),timeoutMs:5000,arguments:{text:'Office initiated Echo'}}));
    await invoke(frame, initial.session, initial.approval.authorization, '0');
    const result = (await messageAt(frame, 3)).message;
    assert.equal(result.outcome, 'execution-success'); assert.deepEqual(result.data, {text:'Office initiated Echo'});
    await page.reload(); await page.waitForFunction(() => window.claim !== null);
    const restoredFrame = page.frames().find(frame => frame.url().startsWith(deskOrigin));
    assert.equal(await page.evaluate(() => window.claim), uuid);
    assert.equal(await restoredFrame.locator('#approve').isDisabled(), true);
    const restored = await establish(restoredFrame, initial.approval);
    assert.notEqual(restored.session, initial.session);
    await restoredFrame.locator('#revoke-call').click();
    const reduced = (await messageAt(restoredFrame, 2)).message;
    assert.equal(reduced.revision, '1'); assert.deepEqual(reduced.snapshot.operations, []);
    await invoke(restoredFrame, restored.session, initial.approval.authorization, '0');
    assert.equal((await messageAt(restoredFrame, 3)).message.outcome, 'not-executed');
    // Wrong claims, key evidence and readiness are terminal, never fallback authorization.
    for (const failure of ['malformed', 'oversized', 'duplicate-hello', 'stale-channel', 'wrong-account', 'wrong-office', 'mismatched-key']) {
        await page.reload(); await page.waitForFunction(() => window.claim !== null);
        const target = page.frames().find(frame => frame.url().startsWith(deskOrigin));
        if (failure === 'wrong-account' || failure === 'mismatched-key') {
            let hello = await sign(target, {kind:'session.hello',lv:1,gate:gateFingerprint,account,desk:uuid,attempt:nonce(),mode:'existing',
                establishment:null,g1Ms:await clock(),priorAuthorization:initial.approval.authorization,gateKey,deskKey:deskFingerprint,gateNonce:nonce()});
            if (failure === 'mismatched-key') {
                const parts = hello.split('.'); const payload = JSON.parse(Buffer.from(parts[1], 'base64url'));
                payload.gateKey.x = 'A'.repeat(43); parts[1] = Buffer.from(JSON.stringify(payload)).toString('base64url'); hello = parts.join('.');
            }
            await page.evaluate(({hello, wrong}) => {
                const first = sent[0]; document.querySelector('iframe').contentWindow.postMessage(JSON.stringify({kind:'channel.transit',cv:1,
                    channel:first.channel,account:wrong ? 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' : 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                    office:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',desk:claim,jws:hello}), new URL(document.querySelector('iframe').src).origin);
            }, {hello, wrong:failure === 'wrong-account'});
        } else if (failure === 'wrong-office') {
            // Once a route is pinned, Office cannot substitute another Office tuple.
            await establish(target, initial.approval);
            await page.evaluate(() => {
                const frame = document.querySelector('iframe'); frame.contentWindow.postMessage(JSON.stringify({kind:'channel.transit',cv:1,
                    channel:sent[0].channel,account:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',office:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',desk:claim,jws:'a.b.c'}),new URL(frame.src).origin);
            });
        } else await page.evaluate(failure => {
            const frame = document.querySelector('iframe');
            const data = failure === 'malformed' ? '{' : failure === 'oversized' ? 'x'.repeat(131073) :
                JSON.stringify(failure === 'duplicate-hello' ? sent[0] : {kind:'channel.identity.query',cv:1,channel:'A'.repeat(43),query:'A'.repeat(43)});
            frame.contentWindow.postMessage(data,new URL(frame.src).origin);
        }, failure);
        await target.waitForFunction(() => /rejected|invalid/.test(document.querySelector('#status').textContent));
        assert.equal(await target.locator('#approve').isDisabled(), true);
        assert.equal(await target.locator('#mount-approve').isDisabled(), true);
    }
    await page.reload(); await page.waitForFunction(() => window.claim !== null);
    const corruptFrame = page.frames().find(frame => frame.url().startsWith(deskOrigin));
    await corruptFrame.evaluate(async () => {
        const db = await new Promise(resolve => {const r=indexedDB.open('pde-desk-mounts',1);r.onsuccess=()=>resolve(r.result);});
        await new Promise((resolve,reject) => {const tx=db.transaction('mounts','readwrite'),store=tx.objectStore('mounts'),r=store.openCursor();
            r.onsuccess=()=>{if(r.result)r.result.update({formatVersion:999});};tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});db.close();
    });
    const badHello = await sign(corruptFrame, {kind:'session.hello',lv:1,gate:gateFingerprint,account,desk:uuid,attempt:nonce(),mode:'existing',
        establishment:null,g1Ms:await clock(),priorAuthorization:initial.approval.authorization,gateKey,deskKey:deskFingerprint,gateNonce:nonce()});
    await send(badHello);
    await corruptFrame.waitForFunction(() => document.querySelector('#status').textContent.includes('Handshake rejected'));
    assert.equal(await corruptFrame.locator('#approve').isDisabled(), true);
    await page.close();
    const deniedContext = await browser.newContext();
    await deniedContext.addInitScript(() => Object.defineProperty(window, 'indexedDB', {get() {throw Error('Storage denied');}}));
    const denied = await deniedContext.newPage(); await denied.goto(deskOrigin);
    await denied.waitForFunction(() => document.querySelector('#status').textContent.includes('installation unavailable'));
    assert.equal(await denied.locator('#desk-uuid').textContent(), '');
    assert.equal(await denied.locator('#approve').isDisabled(), true);
    await deniedContext.close();
    const corruptContext = await browser.newContext(), corrupt = await corruptContext.newPage();
    await corrupt.goto(deskOrigin);
    await corrupt.waitForFunction(() => document.querySelector('#desk-uuid').textContent.length === 36);
    await corrupt.evaluate(async () => {
        const db=await new Promise(resolve=>{const r=indexedDB.open('pde-desk-installation',1);r.onsuccess=()=>resolve(r.result);});
        await new Promise((resolve,reject)=>{const tx=db.transaction('identity','readwrite'),store=tx.objectStore('identity'),r=store.get('installation');
            r.onsuccess=()=>store.put({...r.result,formatVersion:999},'installation');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});db.close();
    });
    await corrupt.reload();
    await corrupt.waitForFunction(() => document.querySelector('#status').textContent.includes('installation unavailable'));
    assert.equal(await corrupt.locator('#desk-uuid').textContent(), '');
    await corruptContext.close();
    console.log(JSON.stringify({artifactIntegrity: own.integrity, resourceArtifactSha256, installation: uuid,
        cases:['standalone without registration','same UUID after reload','corrupt legacy registry ignored',
            'Office artifact iframe Hello/Ready/identity without referrer','readiness grants no authority',
            'signed Hello requires explicit key and Mount approval','signed Echo success','fresh existing Session without repeated approvals',
            'durable Grant reduction rejects Invocation','wrong tuple and key evidence rejected',
            'malformed oversized duplicate and stale messages rejected','malformed retained Mount fails closed',
            'incomplete signed proposal reload creates no authority','reload creates no Session','denied and corrupt IndexedDB fail closed']}));
});
