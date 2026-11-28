import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {findPackageJSON} from 'node:module';
import Assets from '../src/Assets.mjs';
import {createContainer} from './Runtime.mjs';

const projectRoot=fileURLToPath(new URL('../',import.meta.url));
const workspace=path.resolve(projectRoot,'..');
const listen=async(server)=>{server.listen({port:0,host:'127.0.0.1'});await new Promise(resolve=>server.once('listening',resolve));return server.address().port;};

test('Chromium SharedWorker entry accepts the Office Browser attachment path',{timeout:35000},async t=>{
    const chromePath=process.env.CHROME_PATH??'/snap/bin/chromium';
    if(!existsSync(chromePath)){t.skip('Chromium unavailable');return;}
    const profile=await mkdtemp(path.join(os.tmpdir(),'pde-desk-worker-'));
    const officeServer=createServer(),officePort=await listen(officeServer),officeOrigin=`http://127.0.0.1:${officePort}`;
    const deskPortServer=createServer();const deskPort=await listen(deskPortServer);await new Promise(resolve=>deskPortServer.close(resolve));
    const deskOrigin=`http://127.0.0.1:${deskPort}`;
    const roots={'@flancer32/pde-desk-app-web':`${projectRoot}`,'@flancer32/pde-desk-core':`${workspace}/pde-desk-core`,
        '@flancer32/pde-wire':`${workspace}/pde-wire`};
    const resolvePackage=(name,from)=>roots[name]?path.join(roots[name],'package.json'):findPackageJSON(name,from);
    const provider=Assets({readFile,path,fileURLToPath,findPackageJSON:resolvePackage});
    const container=createContainer();container.enableTestMode();container.register('Pde_Desk_Web_Assets$',provider);
    const echo=`${workspace}/pde-desk-echo`;
    const assets=await provider.deliveryAssets(new Map([
        ['/own/application.mjs',new URL(`file://${echo}/web/application.mjs`)],
        ['/own/resource.mjs',new URL(`file://${echo}/web/resource.mjs`)],
        ['/own/definition.mjs',new URL(`file://${echo}/web/definition.mjs`)],
        ['/own/resource/Echo.mjs',new URL(`file://${echo}/src/Echo.mjs`)],
        ['/own/resource/Adapter.mjs',new URL(`file://${echo}/src/Adapter.mjs`)],
        ['/own/application.css',new URL(`file://${echo}/web/application.css`)],
        ['/own/application-mark.png',new URL(`file://${echo}/web/application-mark.png`)],
    ]));
    const document=(await readFile(`${projectRoot}/tmpl/web/document.html`,'utf8')).replace(
        'window.__pdeDeskReady = view => {',
        `window.confirm=()=>true;window.__workerSmokeErrors=[];const error=console.error.bind(console);console.error=(...args)=>{window.__workerSmokeErrors.push(args.map(String).join(' '));error(...args);};`+
        `const NativeSharedWorker=window.SharedWorker;window.SharedWorker=function(...args){`+
        `const worker=new NativeSharedWorker(...args),port=new Proxy(worker.port,{get(target,key){const value=Reflect.get(target,key,target);`+
        `return key==='onmessage'&&typeof value==='function'?value.bind(target):typeof value==='function'?value.bind(target):value;},`+
        `set(target,key,value){if(key==='onmessage')target.onmessage=event=>{if(event.data?.type==='connected'){`+
        `window.parent.postMessage({type:'worker-smoke-ready',deskId:event.data.state?.installation?.id},'${officeOrigin}');}`+
        `return value?.call(target,event);};else target[key]=value;return true;}});return {port,addEventListener:worker.addEventListener.bind(worker)};};window.__pdeDeskReady = view => {`)
        .replace('window.__pdeDeskFail = kind => {',
            `window.__pdeDeskFail = kind => {window.parent.postMessage({type:'worker-smoke-fail',kind,errors:window.__workerSmokeErrors},'${officeOrigin}');`);
    const host=await container.get('Pde_Desk_Web_DevelopmentHost$');
    const desk=await host.startDevelopment({host:'127.0.0.1',port:deskPort,assets,document:Buffer.from(document),trustedOfficeOrigins:[officeOrigin]});
    const officeFiles=new Map([
        ['/Wire.mjs',`${workspace}/pde-wire/src/Wire.mjs`],
        ['/Office.mjs',`${workspace}/pde-office-core/src/Office.mjs`],
        ['/Browser.mjs',`${workspace}/pde-office-app-web/src/Browser.mjs`],
    ]);
    const page=`<!doctype html><meta charset="utf-8"><iframe id="desk-a" title="Desk A"></iframe><iframe id="desk-b" title="Desk B"></iframe><pre id="result">starting</pre><script type="module">
      const result=document.querySelector('#result'),frames=[document.querySelector('#desk-a'),document.querySelector('#desk-b')];
      const report=async value=>{result.textContent=value;await fetch('/result',{method:'POST',headers:{'content-type':'text/plain'},body:value});};
      try{
        const waiting=new Map(frames.map((frame,index)=>[frame.contentWindow,{frame,index,resolve:null}]));
        const readyPromise=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Desk identity not reported by the SharedWorker client')),15000);for(const item of waiting.values())item.resolve=value=>{clearTimeout(timer);item.deskId=value; if([...waiting.values()].every(entry=>entry.deskId))resolve([...waiting.values()].map(entry=>entry.deskId));};window.addEventListener('message',event=>{if(event.origin!=='${deskOrigin}')return;const item=waiting.get(event.source);if(!item)return;if(event.data?.type==='worker-smoke-ready'){item.resolve(event.data.deskId);}if(event.data?.type==='worker-smoke-fail'){clearTimeout(timer);reject(Error('Desk startup failed: '+event.data.kind+'; '+JSON.stringify(event.data.errors)));}});});
        frames.forEach(frame=>frame.src='${deskOrigin}/pde/settings');const deskIds=await readyPromise;
        const [{createWire},{createOffice},{default:Browser}]=await Promise.all([import('/Wire.mjs'),import('/Office.mjs'),import('/Browser.mjs')]);
        const wire=createWire({crypto}),officeFactory=createOffice({wire});
        const browser=Browser({createOffice:officeFactory,persistence:{},logger:{}});
        const channels=[];
        for(let index=0;index<frames.length;index++){
          const identity=await wire.createIdentity(),records=[],office=officeFactory({identity,officeId:crypto.randomUUID(),attachmentRepository:{async list(){return {records};},async create({record}){records.push(record);return {record};},async delete(){records.length=0;}},restoredAttachments:[]});
          channels.push(await browser.attachFrame({office,identity,frame:frames[index],origin:'${deskOrigin}',desk:'echo',deskId:deskIds[index],label:'Worker smoke '+index,wire,approveDesk:async()=>true,approvalTimeoutMs:7000}));
        }
        for(const channel of channels)channel.close();await report('PASS:real SharedWorker routed both Office Browser attachments');
      }catch(error){await report('FAIL:'+String(error?.stack??error));}
    </script>`;
    const result=new Promise(resolve=>officeServer.on('request',(req,res)=>{
        const file=officeFiles.get((req.url??'').split('?')[0]);
        if(file){void readFile(file).then(body=>{res.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'});res.end(body);},()=>res.writeHead(404).end());return;}
        if(req.url==='/'){res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});res.end(page);return;}
        if(req.url==='/result'&&req.method==='POST'){let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{res.writeHead(204).end();resolve(body);});return;}
        res.writeHead(404).end();
    }));
    const debugServer=createServer(),debugPort=await listen(debugServer);await new Promise(resolve=>debugServer.close(resolve));
    const chrome=spawn(chromePath,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run',
        `--remote-debugging-port=${debugPort}`,`--user-data-dir=${profile}`,officeOrigin],{stdio:'ignore'});
    t.after(async()=>{if(chrome.exitCode===null&&chrome.signalCode===null)await new Promise(resolve=>{chrome.once('close',resolve);chrome.kill('SIGTERM');});
        officeServer.closeAllConnections();if(officeServer.listening)await new Promise(resolve=>officeServer.close(resolve));await desk.close();await rm(profile,{recursive:true,force:true});});
    let timer;const outcome=await Promise.race([result,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Browser attachment smoke timed out')),25000);})]);clearTimeout(timer);
    assert.match(outcome,/^PASS:/,outcome);
});
