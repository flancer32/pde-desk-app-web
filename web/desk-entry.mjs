// This module intentionally has no imports: clear a launched view's fragment before loading application code.
const route = `${location.pathname}${location.search}`;
const source = location.hash.startsWith('#') ? location.hash.slice(1) : '';
/** @typedef {{token:string;officeOrigin:string;frameIndex:number}|{error:unknown}} DeskLaunch */
let launchMode = false;
/** @type {DeskLaunch|undefined} */ let launch;
if (source) {
    const fields = new URLSearchParams(source);
    launchMode = fields.has('pdeDeskView');
    if (launchMode) {
        history.replaceState(history.state,'',route);
        const names = [...fields.keys()].sort().join(',');
        const token = fields.get('launch'), officeOrigin = fields.get('officeOrigin'), frameIndex = fields.get('frameIndex');
        try {
            if (typeof officeOrigin !== 'string') throw Error('Desk trust Office origin is missing');
            const parsed = new URL(officeOrigin);
            const bytes = typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) &&
                Uint8Array.from(atob(token.replaceAll('-','+').replaceAll('_','/').padEnd(44,'=')),char=>char.charCodeAt(0));
            const canonical = bytes && btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
            if (names !== 'frameIndex,launch,officeOrigin,pdeDeskView' || fields.get('pdeDeskView') !== '1' ||
                fields.getAll('pdeDeskView').length !== 1 || fields.getAll('launch').length !== 1 ||
                fields.getAll('officeOrigin').length !== 1 || fields.getAll('frameIndex').length !== 1 ||
                parsed.protocol !== 'https:' || parsed.origin !== officeOrigin || !bytes || bytes.length !== 32 || canonical !== token ||
                !/^(0|[1-9][0-9]*)$/.test(frameIndex ?? '') || !Number.isSafeInteger(Number(frameIndex)))
                throw Error('Desk trust launch is invalid');
            launch = Object.freeze({token,officeOrigin,frameIndex:Number(frameIndex)});
        } catch (error) {launch = Object.freeze({error});}
    }
}
if (launchMode) {
    const status = document.getElementById('status');
    if (!status) throw Error('Missing Desk trust status element');
    if (!launch || 'error' in launch) {
        status.textContent = 'Desk trust view could not start. Close this tab and retry from Office.';
    } else {
        status.textContent = 'Opening Desk trust view…';
        void import('./trust-view.mjs').then(({startTrustView})=>startTrustView(launch)).catch(()=>{
        status.textContent='Desk trust view could not connect to its Office installation.';
        });
    }
} else void import('./desk.mjs');
