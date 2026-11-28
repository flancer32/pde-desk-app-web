import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer as createHttpServer} from 'node:http';
import {createServer as createHttpsServer} from 'node:https';
import {execFileSync,spawn} from 'node:child_process';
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

test('Chromium SharedWorker runs Gate trust and Office-routed Echo invocation',{timeout:35000},async t=>{
    const chromePath=process.env.CHROME_PATH??'/snap/bin/chromium';
    if(!existsSync(chromePath)){t.skip('Chromium unavailable');return;}
    const profile=await mkdtemp(path.join(os.tmpdir(),'pde-desk-worker-'));
    const keyFile=path.join(profile,'office.key'),certFile=path.join(profile,'office.crt');
    execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',keyFile,'-out',certFile,
        '-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],{stdio:'ignore'});
    const officeServer=createHttpsServer({key:await readFile(keyFile),cert:await readFile(certFile)}),officePort=await listen(officeServer),officeOrigin=`https://127.0.0.1:${officePort}`;
    let desk,chrome;
    t.after(async()=>{if(chrome&&chrome.exitCode===null&&chrome.signalCode===null)await new Promise(resolve=>{chrome.once('close',resolve);chrome.kill('SIGTERM');});
        officeServer.closeAllConnections();if(officeServer.listening)await new Promise(resolve=>officeServer.close(resolve));if(desk)await desk.close();await rm(profile,{recursive:true,force:true});});
    const deskPortServer=createHttpServer();const deskPort=await listen(deskPortServer);await new Promise(resolve=>deskPortServer.close(resolve));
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
        ['/own/manifest.webmanifest',new URL(`file://${echo}/web/manifest.webmanifest`)],
    ]));
    let document=(await readFile(`${projectRoot}/tmpl/web/document.html`,'utf8')).replace(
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
    const trustHook=`<script>
      window.addEventListener('message',async event=>{
        if(event.origin!=='${officeOrigin}'||event.source!==window.opener||event.data?.type!=='worker-smoke-start-trust')return;
        const send=(type,status)=>window.opener.postMessage({type,status},'${officeOrigin}');
        try{
          const begin=document.querySelector('#trust-begin'),approve=document.querySelector('#trust-approve');
          for(let i=0;i<200&&begin?.disabled;i++)await new Promise(resolve=>setTimeout(resolve,25));
          if(!begin||begin.disabled)throw Error('Trust begin was not enabled after Desk match');begin.click();
          for(let i=0;i<200&&!document.querySelector('#trust-candidate')?.textContent.includes('Gate origin:');i++)await new Promise(resolve=>setTimeout(resolve,25));
          if(!approve||approve.disabled)throw Error('Trust candidate was not ready for approval');approve.click();
          for(let i=0;i<200;i++){const status=document.querySelector('#trust-status')?.textContent??'';if(status.includes('trusted by this Desk')){send('worker-smoke-gate-result',status);return;}if(status.includes('was not saved'))throw Error(status);await new Promise(resolve=>setTimeout(resolve,25));}
          throw Error(document.querySelector('#trust-status')?.textContent??'Trust approval timed out');
        }catch(error){send('worker-smoke-gate-failure',String(error?.message??error));}
      });
    </script>`;
    document=document.replace('</body>',trustHook+'</body>');
    const host=await container.get('Pde_Desk_Web_DevelopmentHost$');
    desk=await host.startDevelopment({host:'127.0.0.1',port:deskPort,assets,document:Buffer.from(document),trustedOfficeOrigins:[officeOrigin]});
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
        const channels=[],offices=[];
        for(let index=0;index<frames.length;index++){
          const identity=await wire.createIdentity(),records=[],office=officeFactory({identity,officeId:crypto.randomUUID(),attachmentRepository:{async list(){return {records};},async create({record}){records.push(record);return {record};},async delete(){records.length=0;}},restoredAttachments:[]});
          offices.push(office);
          channels.push(await browser.attachFrame({office,identity,frame:frames[index],origin:'${deskOrigin}',desk:'echo',deskId:deskIds[index],label:'Worker smoke '+index,wire,approveDesk:async()=>true,approvalTimeoutMs:7000}));
        }
        const gate=await wire.createIdentity(),account=crypto.randomUUID(),gateOrigin='https://gate.example.test';
        const launchBytes=crypto.getRandomValues(new Uint8Array(32)),launch=btoa(String.fromCharCode(...launchBytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
        const popup=window.open('about:blank','worker-smoke-gate');if(!popup)throw Error('Gate trust popup was blocked');
        let viewLoaded=false,launchArmed=false,started=false,resolveGate;
        const gateResult=new Promise(resolve=>{resolveGate=resolve;});
        const startTrust=()=>{if(viewLoaded&&launchArmed&&!started){started=true;popup.postMessage({type:'pde.desk.view.start',v:1,launch},'${deskOrigin}');}};
        window.addEventListener('message',event=>{
          if(event.origin!== '${deskOrigin}'||event.source!==popup)return;
          if(event.data?.type==='pde.desk.view.loaded'&&event.data.launch===launch){viewLoaded=true;startTrust();return;}
          if(event.data?.type==='worker-smoke-gate-result'){resolveGate({ok:true,status:event.data.status});return;}
          if(event.data?.type==='worker-smoke-gate-failure')resolveGate({ok:false,status:event.data.status});
        });
        channels[0].onAdmin(async message=>{
          if(message.type==='pde.desk.admin.armed'&&message.launch===launch){launchArmed=true;startTrust();return;}
          if(message.type==='pde.desk.admin.ready'&&message.launch===launch){
            const fingerprint=await wire.thumbprint(message.publicJwk);
            popup.postMessage({type:'pde.desk.view.match',v:1,launch,deskId:message.deskId,fingerprint},'${deskOrigin}');
            popup.postMessage({type:'worker-smoke-start-trust'},'${deskOrigin}');return;
          }
          if(message.type==='pde.desk.admin.evidence.request'){
            const issuedAt=Date.now(),expiresAt=issuedAt+30000,challengeId=crypto.randomUUID();
            const nonceBytes=crypto.getRandomValues(new Uint8Array(32)),nonce=btoa(String.fromCharCode(...nonceBytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
            const transcript=new TextEncoder().encode(JSON.stringify(['pde.gate.desk-trust.v1',challengeId,gateOrigin,gate.id,account,message.officeId,message.deskId,message.attempt,nonce,issuedAt,expiresAt]));
            const signature=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('Ed25519',gate.privateKey,transcript)))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
            const proof={purpose:'desk-trust-v1',challengeId,origin:gateOrigin,gate:gate.id,account,officeId:message.officeId,deskId:message.deskId,attempt:message.attempt,nonce,issuedAt,expiresAt,publicJwk:gate.publicJwk,signature};
            channels[0].sendAdmin({type:'pde.desk.admin.evidence',v:1,request:message.request,gateOrigin,identity:{id:gate.id,publicJwk:gate.publicJwk},proof});
          }
        });
        const launchParams=new URLSearchParams({pdeDeskView:'1',launch,officeOrigin:location.origin,frameIndex:'0'});
        channels[0].sendAdmin({type:'pde.desk.admin.launch',v:1,launch,expiresAt:Date.now()+60000,account});
        popup.location.href='${deskOrigin}/pde/settings#'+launchParams.toString();
        const trust=await Promise.race([gateResult,new Promise((_,reject)=>setTimeout(()=>reject(Error('Gate trust flow timed out')),15000))]);
        if(!trust.ok)throw Error('Gate trust failed: '+trust.status);
        const invoke=async index=>{
          const office=offices[index],delivery={gate:gate.id,account,communication:channels[index].communication};office.connect(delivery);
          const request=wire.message('invocation.request',{gate:gate.id,account,office:office.id,consumer:crypto.randomUUID(),desk:'echo'},
            {deskId:deskIds[index],invocation:crypto.randomUUID(),operation:'call',arguments:{text:'MiXeD'}});
          const signed=await office.receive(await wire.sign(request,gate),delivery),deskKey=office.snapshot().desks.find(item=>item.desk==='echo').publicJwk;
          return wire.correlate(await wire.verify(signed,deskKey),request).body;
        };
        const invocations=await Promise.all([invoke(0),invoke(1)]);
        if(invocations.some(body=>body.outcome!=='success'||body.result?.text!=='MiXeD'))throw Error('Echo Invocation failed: '+JSON.stringify(invocations));
        popup.close();for(const channel of channels)channel.close();
        await report('PASS:two Office Browser attachments; Gate trust persisted; two signed Echo Invocations succeeded');
      }catch(error){await report('FAIL:'+String(error?.stack??error));}
    </script>`;
    const result=new Promise(resolve=>officeServer.on('request',(req,res)=>{
        const file=officeFiles.get((req.url??'').split('?')[0]);
        if(file){void readFile(file).then(body=>{res.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'});res.end(body);},()=>res.writeHead(404).end());return;}
        if(req.url==='/'){res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});res.end(page);return;}
        if(req.url==='/result'&&req.method==='POST'){let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{res.writeHead(204).end();resolve(body);});return;}
        res.writeHead(404).end();
    }));
    const debugServer=createHttpServer(),debugPort=await listen(debugServer);await new Promise(resolve=>debugServer.close(resolve));
    chrome=spawn(chromePath,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run',
        '--disable-popup-blocking','--ignore-certificate-errors',
        `--remote-debugging-port=${debugPort}`,`--user-data-dir=${profile}`,officeOrigin],{stdio:'ignore'});
    let timer;const outcome=await Promise.race([result,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Browser attachment smoke timed out')),25000);})]);clearTimeout(timer);
    assert.match(outcome,/^PASS:/,outcome);
});
