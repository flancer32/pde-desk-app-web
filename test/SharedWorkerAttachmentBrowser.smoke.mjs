import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer as createHttpServer,request as httpRequest} from 'node:http';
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
/** @param {any} server */
const listen=async(server)=>{server.listen({port:0,host:'127.0.0.1'});await new Promise(resolve=>server.once('listening',resolve));return server.address().port;};

test('Chromium SharedWorker runs Gate trust, Echo settings and Office-routed invocation',{timeout:35000},async t=>{
    const chromePath=process.env.CHROME_PATH??'/snap/bin/chromium';
    if(!existsSync(chromePath)){t.skip('Chromium unavailable');return;}
    const profile=await mkdtemp(path.join(os.tmpdir(),'pde-desk-worker-'));
    const keyFile=path.join(profile,'office.key'),certFile=path.join(profile,'office.crt');
    execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',keyFile,'-out',certFile,
        '-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],{stdio:'ignore'});
    const tls={key:await readFile(keyFile),cert:await readFile(certFile)};
    const officeServer=createHttpsServer(tls),officePort=await listen(officeServer),officeOrigin=`https://127.0.0.1:${officePort}`;
    /** @type {any} */ let desk;
    /** @type {any} */ let deskProxy;
    /** @type {any} */ let chrome;
    t.after(async()=>{if(chrome&&chrome.exitCode===null&&chrome.signalCode===null)await new Promise(resolve=>{chrome.once('close',resolve);chrome.kill('SIGTERM');});
        officeServer.closeAllConnections();if(officeServer.listening)await new Promise(resolve=>officeServer.close(resolve));
        if(deskProxy){deskProxy.closeAllConnections();if(deskProxy.listening)await new Promise(resolve=>deskProxy.close(resolve));}
        if(desk)await desk.close();await rm(profile,{recursive:true,force:true});});
    const deskPortServer=createHttpServer();const deskPort=await listen(deskPortServer);await new Promise(resolve=>deskPortServer.close(resolve));
    const deskHttpsPortServer=createHttpServer();const deskHttpsPort=await listen(deskHttpsPortServer);await new Promise(resolve=>deskHttpsPortServer.close(resolve));
    const deskOrigin=`https://127.0.0.1:${deskHttpsPort}`;
    /** @type {Record<string,string>} */ const roots={'@flancer32/pde-desk-app-web':`${projectRoot}`,'@flancer32/pde-desk-core':`${workspace}/pde-desk-core`,
        '@flancer32/pde-wire':`${workspace}/pde-wire`};
    /** @param {string} name @param {string} [from] */
    const resolvePackage=(name,from)=>roots[name]?path.join(roots[name],'package.json'):findPackageJSON(name,from);
    const provider=Assets({readFile,path,fileURLToPath,findPackageJSON:resolvePackage});
    const container=createContainer();container.enableTestMode();container.register('Pde_Desk_Web_Assets$',provider);
    const echo=`${workspace}/pde-desk-echo`;
    const assets=await provider.deliveryAssets(new Map([
        ['/own/application.mjs',new URL(`file://${echo}/web/application.mjs`)],
        ['/own/resource.mjs',new URL(`file://${echo}/web/resource.mjs`)],
        ['/own/definition.mjs',new URL(`file://${echo}/web/definition.mjs`)],
        ['/own/resource/Echo.mjs',new URL(`file://${echo}/src/Echo.mjs`)],
        ['/own/resource/Settings.mjs',new URL(`file://${echo}/src/Settings.mjs`)],
        ['/own/resource/Adapter.mjs',new URL(`file://${echo}/src/Adapter.mjs`)],
        ['/own/application.css',new URL(`file://${echo}/web/application.css`)],
        ['/own/application-mark.png',new URL(`file://${echo}/web/application-mark.png`)],
        ['/own/application-icon-192.png',new URL(`file://${echo}/web/application-icon-192.png`)],
        ['/own/manifest.webmanifest',new URL(`file://${echo}/web/manifest.webmanifest`)],
    ]));
    /** @param {string} source @param {string} name */
    const templateBlock=(source,name)=>source.match(new RegExp(`{%\\s*block ${name}\\s*%}([\\s\\S]*?){%\\s*endblock\\s*%}`))?.[1]??'';
    const layoutTemplate=await readFile(`${projectRoot}/tmpl/web/layout.html`,'utf8');
    const deskTemplate=await readFile(`${projectRoot}/tmpl/web/document.html`,'utf8');
    const pagesTemplate=await readFile(`${projectRoot}/tmpl/web/pages.html`,'utf8');
    let document=layoutTemplate
        .replace('{% block document_head %}{% endblock %}',templateBlock(deskTemplate,'document_head'))
        .replace('{% block document_body %}{% endblock %}',templateBlock(deskTemplate,'document_body').replace('{% include "pages.html" %}',pagesTemplate))
        .replace(/{{\s*resourceEntryPoint\s*}}/g,'/echo').replace(/{{\s*resourceLabel\s*}}/g,'Echo')
        .replace(/{%[\s\S]*?%}/g,'');
    const workerSmokeProxy=`window.confirm=()=>true;if(localStorage.getItem('pde-desk-echo:textCase')===null)localStorage.setItem('pde-desk-echo:textCase','upper');`+
        `window.__workerSmokeErrors=[];const error=console.error.bind(console);console.error=(...args)=>{window.__workerSmokeErrors.push(args.map(String).join(' '));error(...args);};`+
        `window.addEventListener('error',event=>window.__workerSmokeErrors.push(String(event.message||event.error||'browser error')));`+
        `window.addEventListener('unhandledrejection',event=>window.__workerSmokeErrors.push(String(event.reason||'unhandled rejection')));`+
        `const NativeSharedWorker=window.SharedWorker;window.SharedWorker=function(...args){`+
        `const worker=new NativeSharedWorker(...args),port=new Proxy(worker.port,{get(target,key){const value=Reflect.get(target,key,target);`+
        `return key==='onmessage'&&typeof value==='function'?value.bind(target):typeof value==='function'?value.bind(target):value;},`+
        `set(target,key,value){if(key==='onmessage')target.onmessage=event=>{if(event.data?.type==='connected'){`+
        `(window.opener||window.parent).postMessage({type:'worker-smoke-ready',deskId:event.data.state?.installation?.id},'${officeOrigin}');}`+
        `if(event.data?.type==='endpoint-dispatch'){(window.opener||window.parent).postMessage({type:'worker-smoke-endpoint',operation:event.data.operation,invocationId:event.data.executionContext?.invocationId},'${officeOrigin}');`+
        `if(window.__workerSmokeFailNextEndpoint){window.__workerSmokeFailNextEndpoint=false;target.postMessage({type:'endpoint-result',requestId:event.data.requestId,error:'test endpoint failure'});return;}}`+
        `return value?.call(target,event);};else target[key]=value;return true;}});worker.port.addEventListener('message',event=>{if(event.data?.type==='reset')(window.opener||window.parent).postMessage({type:'worker-smoke-reset-complete'},'${officeOrigin}');});window.__workerSmokeWorker=worker;return {port,addEventListener:worker.addEventListener.bind(worker)};};`+
        `window.addEventListener('message',async event=>{if(event.source!==window.opener||event.origin!=='${officeOrigin}'||event.data?.type!=='worker-smoke-overview-probe')return;`+
        `let status=null,selector=null;for(let index=0;index<200;index++){status=document.querySelector('[data-pde-page="/pde/overview"] [data-pde-status]');`+
        `selector=document.querySelector('.pde-office-context select');if(status&&selector)break;await new Promise(resolve=>setTimeout(resolve,25));}`+
        `event.source.postMessage({type:'worker-smoke-overview-state',status:status?.textContent??null,office:selector?.value??null,`+
        `optionCount:selector?.options?.length??0},event.origin);});window.__workerSmokeFailNextEndpoint=false;`;
    document=document.replace('window.__pdeDeskReady = () => {',`${workerSmokeProxy}window.__pdeDeskReady = () => {`)
        .replace('window.__pdeDeskFail = kind => {',
            `window.__pdeDeskFail = kind => {(window.opener||window.parent).postMessage({type:'worker-smoke-fail',kind,errors:window.__workerSmokeErrors},'${officeOrigin}');`);
    const resourceTemplate=await readFile(`${projectRoot}/tmpl/web/resource-document.html`,'utf8');
    const echoTemplate=await readFile(`${echo}/tmpl/adapt/@flancer32/pde-desk-app-web/web/resource.html`,'utf8');
    const trustHook=`<script>
      const officeWindow=()=>window.opener||window.parent;
      const sendResourceEvent=(type,data)=>officeWindow().postMessage({type,...data},'${officeOrigin}');
      window.addEventListener('message',async event=>{
        if(event.origin!=='${officeOrigin}'||event.source!==officeWindow())return;
        if(event.data?.type==='worker-smoke-ui-probe'){
          if(document.querySelector('#resource-app'))for(let i=0;i<200&&!document.querySelector('.echo-resource');i++)await new Promise(resolve=>setTimeout(resolve,25));
          sendResourceEvent('worker-smoke-ui-state',{deskAppHidden:document.querySelector('#desk-app')?.hidden===true,
            trustViewAbsent:document.querySelector('#desk-trust-view')===null,
            resourceMounted:document.querySelector('.echo-resource')!==null,
            resourceAppVisible:document.querySelector('#resource-app')?.hidden===false});return;
        }
        if(event.data?.type==='worker-smoke-fail-next-endpoint'){window.__workerSmokeFailNextEndpoint=true;return;}
        if(event.data?.type==='worker-smoke-reset'){
          if(!window.confirm('Reset PDE data for this Desk?')){sendResourceEvent('worker-smoke-reset-cancelled',{});return;}
          const worker=window.__workerSmokeWorker;if(!worker){sendResourceEvent('worker-smoke-reset-failed',{});return;}
          worker.port.addEventListener('message',message=>{if(message.data?.type==='reset')sendResourceEvent('worker-smoke-reset-complete',{});});
          worker.port.postMessage({type:'request',requestId:'worker-smoke-reset',action:'resetDeskInstallation',args:{confirmed:true}});return;
        }
        if(event.data?.type==='worker-smoke-read-case'){
          let select;for(let i=0;i<200&&!select;i++){select=document.querySelector('#echo-text-case');if(!select)await new Promise(resolve=>setTimeout(resolve,25));}
          sendResourceEvent('worker-smoke-case-state',{value:localStorage.getItem('pde-desk-echo:textCase'),selected:select?.value});
          return;
        }
        if(event.data?.type==='worker-smoke-set-case'){
          let select;for(let i=0;i<200&&!select;i++){select=document.querySelector('#echo-text-case');if(!select)await new Promise(resolve=>setTimeout(resolve,25));}
          if(!select){sendResourceEvent('worker-smoke-resource-failure',{reason:'Echo settings form unavailable'});return;}
          select.value=event.data.value;select.closest('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
          setTimeout(()=>sendResourceEvent('worker-smoke-case-saved',{value:localStorage.getItem('pde-desk-echo:textCase'),selected:select.value}),0);
        }
      });
      window.addEventListener('storage',event=>{if(event.key==='pde-desk-echo:textCase'||event.key===null)
        setTimeout(()=>sendResourceEvent('worker-smoke-storage-observed',{value:localStorage.getItem('pde-desk-echo:textCase'),selected:document.querySelector('#echo-text-case')?.value}),0);});
      window.addEventListener('load',async()=>{
        if(!document.querySelector('#resource-app'))return;
        for(let i=0;i<200&&!document.querySelector('.echo-resource');i++)await new Promise(resolve=>setTimeout(resolve,25));
        sendResourceEvent('worker-smoke-ui-state',{resourceMounted:document.querySelector('.echo-resource')!==null,
          resourceAppVisible:document.querySelector('#resource-app')?.hidden===false});
      },{once:true});
    </script>`;
    let resourceDocument=layoutTemplate
        .replace('{% block document_body %}{% endblock %}',templateBlock(resourceTemplate,'document_body'))
        .replace('{% block document_title %}PDE Desk{% endblock %}',templateBlock(echoTemplate,'document_title'))
        .replace('{% block document_head %}{% endblock %}',templateBlock(echoTemplate,'document_head'))
        .replace('{% block context_links %}{% endblock %}',templateBlock(echoTemplate,'context_links'))
        .replace(/{{\s*deskName\s*}}/g,'Echo')
        .replace(/{{\s*resourceEntryPoint\s*}}/g,'/echo').replace(/{{\s*resourceLabel\s*}}/g,'Echo')
        .replace(/{%[\s\S]*?%}/g,'');
    resourceDocument=resourceDocument
        .replace('<script type="module" src="/pde/desk/resource-entry.mjs">',
            `<script>if(localStorage.getItem('pde-desk-echo:textCase')===null)localStorage.setItem('pde-desk-echo:textCase','upper');</script><script type="module" src="/pde/desk/resource-entry.mjs">`)
        .replace('</body>',trustHook+'</body>');
    document=document.replace('</body>',trustHook+'</body>');
    const bridgeDocument=await provider.bridgeDocument();
    const bridgeTestHook=`<script>window.addEventListener('message',event=>{
      if(event.origin!=='${officeOrigin}'||event.source!==window.parent)return;
      if(event.data?.type==='worker-smoke-ui-probe')window.parent.postMessage({type:'worker-smoke-ui-state',deskAppHidden:true,trustViewAbsent:true},'${officeOrigin}');
      if(event.data?.type==='worker-smoke-fail-next-endpoint')window.__workerSmokeFailNextEndpoint=true;
    });
    window.addEventListener('storage',event=>{if(event.key==='pde-desk-echo:textCase'||event.key===null)
      setTimeout(()=>window.parent.postMessage({type:'worker-smoke-storage-observed',value:localStorage.getItem('pde-desk-echo:textCase')},'${officeOrigin}'),0);});
    </script>`;
    const bridgeHtml=Buffer.from(bridgeDocument).toString('utf8').replace('</body>',
        `<script>${workerSmokeProxy}window.__pdeDeskFail=kind=>(window.opener||window.parent).postMessage({type:'worker-smoke-fail',kind,errors:window.__workerSmokeErrors},'${officeOrigin}');</script>${bridgeTestHook}</body>`);
    const host=await container.get('Pde_Desk_Web_DevelopmentHost$');
    const routeDocuments=new Map(/** @type {Array<[string,Uint8Array]>} */ ([['/',Buffer.from(document)],['/help/',Buffer.from('<main>Help</main>')],['/echo',Buffer.from(resourceDocument)],
      ['/pde/bridge',Buffer.from(bridgeHtml)],
      ...['/legal/','/contacts/','/pde/overview','/pde/access','/pde/connections','/pde/activity','/pde/installation'].map(route=>[route,Buffer.from(document)])]));
    desk=await host.startDevelopment({host:'127.0.0.1',port:deskPort,assets,documents:routeDocuments,resourceRoutes:['/echo'],trustedOfficeOrigins:[officeOrigin]});
    deskProxy=createHttpsServer(tls,(req,res)=>{
        const upstream=httpRequest({host:'127.0.0.1',port:deskPort,path:req.url,method:req.method,headers:{...req.headers,host:`127.0.0.1:${deskPort}`}},reply=>{
            res.writeHead(reply.statusCode??502,reply.headers??{});reply.pipe(res);
        });
        upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});req.pipe(upstream);
    });
    await new Promise((resolve,reject)=>{deskProxy.once('error',reject);deskProxy.listen(deskHttpsPort,'127.0.0.1',resolve);});
    const officeFiles=new Map([
        ['/Wire.mjs',`${workspace}/pde-wire/src/Wire.mjs`],
        ['/Office.mjs',`${workspace}/pde-office-core/src/Office.mjs`],
        ['/Browser.mjs',`${workspace}/pde-office-app-web/src/Browser.mjs`],
    ]);
    const page=`<!doctype html><meta charset="utf-8"><iframe id="desk-a" title="Desk A"></iframe><iframe id="desk-b" title="Desk B"></iframe><iframe id="echo-resource" title="Echo Resource"></iframe><pre id="result">starting</pre><script type="module">
      const result=document.querySelector('#result'),frames=[document.querySelector('#desk-a'),document.querySelector('#desk-b')],resourceFrame=document.querySelector('#echo-resource'),endpointEvents=[];
      window.addEventListener('message',event=>{if(event.origin==='${deskOrigin}'&&event.data?.type==='worker-smoke-endpoint')endpointEvents.push({index:frames.findIndex(frame=>frame.contentWindow===event.source),...event.data});});
      const report=async value=>{result.textContent=value;await fetch('/result',{method:'POST',headers:{'content-type':'text/plain'},body:value});};
      let progress='runtime startup';try{
        const waiting=new Map(frames.map((frame,index)=>[frame.contentWindow,{frame,index,resolve:null}]));
        const readyPromise=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Desk identity not reported by the SharedWorker client')),15000);for(const item of waiting.values())item.resolve=value=>{clearTimeout(timer);item.deskId=value; if([...waiting.values()].every(entry=>entry.deskId))resolve([...waiting.values()].map(entry=>entry.deskId));};window.addEventListener('message',event=>{if(event.origin!=='${deskOrigin}')return;const item=waiting.get(event.source);if(!item)return;if(event.data?.type==='worker-smoke-ready'){item.resolve(event.data.deskId);}if(event.data?.type==='worker-smoke-fail'){clearTimeout(timer);reject(Error('Desk startup failed: '+JSON.stringify(event.data)));}});});
        const [{createWire},{createOffice},{default:Browser}]=await Promise.all([import('/Wire.mjs'),import('/Office.mjs'),import('/Browser.mjs')]);
        const wire=createWire({crypto}),officeFactory=createOffice({wire});
        const browser=Browser({createOffice:officeFactory,persistence:{},logger:{}});
        frames.forEach(frame=>{frame.hidden=true;frame.style.display='none';frame.src='${deskOrigin}/pde/bridge';});
        const deskIds=await readyPromise;
        const bootstrappedIds=await Promise.all(frames.map(frame=>browser.requestDeskBootstrap({frame,windowObject:window,origin:'${deskOrigin}'})));
        if(JSON.stringify(bootstrappedIds)!==JSON.stringify(deskIds))throw Error('Office bootstrap did not match the Desk SharedWorker identities');
        const uiStates=await Promise.all(frames.map(frame=>new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('Desk execution iframe did not answer the presentation probe')),3000);
          const listener=event=>{if(event.source!==frame.contentWindow||event.origin!=='${deskOrigin}'||event.data?.type!=='worker-smoke-ui-state')return;
            clearTimeout(timer);window.removeEventListener('message',listener);resolve(event.data);};window.addEventListener('message',listener);
          frame.contentWindow.postMessage({type:'worker-smoke-ui-probe'},'${deskOrigin}');
        })));
        if(frames.some(frame=>!frame.hidden||getComputedStyle(frame).display!=='none')||
            uiStates.some(state=>!state.deskAppHidden||!state.trustViewAbsent))
          throw Error('Embedded execution iframe exposed or mounted the Resource presentation');
        progress='exact-origin Office bootstrap and hidden Desk execution passed';
        const channels=[],offices=[],officeIdentities=[],gateIdentity=await wire.createIdentity(),account=crypto.randomUUID(),
          gate=await wire.thumbprint(gateIdentity.publicJwk);
        const fetchPublisherEvidence=(officeId,deskId)=>async({attempt})=>{
          const challengeId=crypto.randomUUID(),nonceBytes=crypto.getRandomValues(new Uint8Array(32)),
            nonce=btoa(String.fromCharCode(...nonceBytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,''),
            issuedAt=Date.now(),expiresAt=issuedAt+30000,publicJwk={kty:'OKP',crv:'Ed25519',x:gateIdentity.publicJwk.x},
            transcript=new TextEncoder().encode(JSON.stringify(['pde.gate.desk-trust.v1',challengeId,location.origin,gate,account,officeId,deskId,attempt,nonce,issuedAt,expiresAt])),
            signature=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('Ed25519',gateIdentity.privateKey,transcript))))
              .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
          return {identity:{id:gate,publicJwk},proof:{purpose:'desk-trust-v1',challengeId,origin:location.origin,gate,account,officeId,
            deskId,attempt,nonce,issuedAt,expiresAt,publicJwk,signature}};
        };
        for(let index=0;index<frames.length;index++){
          const identity=await wire.createIdentity(),records=[],officeId=crypto.randomUUID(),office=officeFactory({identity,officeId,attachmentRepository:{async list(){return {records};},async create({record}){records.push(record);return {record};},async delete(){records.length=0;}},restoredAttachments:[]});
          offices.push(office);officeIdentities.push(identity);
          channels.push(await browser.attachFrame({office,identity,frame:frames[index],origin:'${deskOrigin}',desk:'echo',deskId:deskIds[index],label:'Worker smoke '+index,
            wire,gate,account,nonceOffice:crypto.randomUUID(),fetchPublisherEvidence:fetchPublisherEvidence(officeId,deskIds[index]),requireF7v2:true,approvalTimeoutMs:7000}));
        }
        channels[0].close();
        channels[0]=await browser.attachFrame({office:offices[0],identity:officeIdentities[0],frame:frames[0],origin:'${deskOrigin}',desk:'echo',deskId:deskIds[0],
          label:'Worker smoke 0',wire,offlineReconnect:true,approvalTimeoutMs:7000});
        progress='F7 v2 Add and Desk SharedWorker offline reconnect passed';
        const invoke=async(index,text='MiXeD')=>{
          const office=offices[index],delivery={gate,account,communication:channels[index].communication};office.connect(delivery);
          const request=wire.message('invocation.request',{gate,account,office:office.id,consumer:crypto.randomUUID(),desk:'echo'},
            {deskId:deskIds[index],invocation:crypto.randomUUID(),operation:'call',arguments:{text}});
          const signed=await office.receive(await wire.sign(request,gateIdentity),delivery),deskKey=office.snapshot().desks.find(item=>item.desk==='echo').publicJwk;
          return wire.correlate(await wire.verify(signed,deskKey),request).body;
        };
        const initialCalls=await Promise.all([invoke(0),invoke(1)]);
        if(initialCalls.some(body=>body.outcome!=='success'||body.result?.text!=='MIXED'))throw Error('Hidden Echo operation failed before a standalone Desk tab opened: '+JSON.stringify(initialCalls));
        resourceFrame.hidden=true;resourceFrame.src='${deskOrigin}/echo';
        const resourceState=await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>reject(Error('Rendered Echo Resource did not mount')),5000);
          const listener=event=>{if(event.source!==resourceFrame.contentWindow||event.origin!=='${deskOrigin}'||event.data?.type!=='worker-smoke-ui-state')return;
            clearTimeout(timer);window.removeEventListener('message',listener);resolve(event.data);};window.addEventListener('message',listener);
          resourceFrame.addEventListener('load',()=>resourceFrame.contentWindow.postMessage({type:'worker-smoke-ui-probe'},'${deskOrigin}'),{once:true});
        });
        if(!resourceState.resourceMounted||!resourceState.resourceAppVisible||resourceState.deskAppHidden)
          throw Error('The /echo route did not serve and mount the standalone Resource document: '+JSON.stringify(resourceState));
        const standalone=window.open('about:blank','worker-smoke-standalone');if(!standalone)throw Error('Standalone Desk tab was blocked');
        const standaloneReady=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Standalone view did not connect to SharedWorker')),10000);window.addEventListener('message',event=>{if(event.source!==standalone||event.origin!=='${deskOrigin}')return;if(event.data?.type==='worker-smoke-ready'){clearTimeout(timer);resolve(event.data.deskId);}if(event.data?.type==='worker-smoke-fail'){clearTimeout(timer);reject(Error('Standalone Desk failed: '+event.data.kind));}});});
        standalone.location.href='${deskOrigin}/pde/overview?worker-smoke=standalone#office='+offices[0].id;
        const standaloneDeskId=await standaloneReady;if(standaloneDeskId!==deskIds[0])throw Error('Standalone Desk reached a different SharedWorker installation');
        const overviewStatePromise=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Overview presentation probe timed out')),7000);
          const listener=event=>{if(event.source!==standalone||event.origin!=='${deskOrigin}'||event.data?.type!=='worker-smoke-overview-state')return;
            clearTimeout(timer);window.removeEventListener('message',listener);resolve(event.data);};window.addEventListener('message',listener);});
        standalone.postMessage({type:'worker-smoke-overview-probe'},'${deskOrigin}');
        const overviewState=await overviewStatePromise;
        if(!/Desk-wide context with details for Office/u.test(overviewState.status??'')||overviewState.office!==offices[0].id||overviewState.optionCount<2)
          throw Error('Overview did not project the attached Office and its shared selector from the active Runtime Owner: '+JSON.stringify(overviewState));
        const caseStatePromise=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Echo Resource state was not rendered')),5000);window.addEventListener('message',event=>{if(event.source!==resourceFrame.contentWindow||event.origin!=='${deskOrigin}')return;if(event.data?.type==='worker-smoke-case-state'){clearTimeout(timer);resolve(event.data);}});});
        resourceFrame.contentWindow.postMessage({type:'worker-smoke-read-case'},'${deskOrigin}');
        const initial=await caseStatePromise;if(initial.value!=='upper'||initial.selected!=='upper')throw Error('Existing Echo upper setting did not survive Runtime startup: '+JSON.stringify(initial));
        frames[0].contentWindow.postMessage({type:'worker-smoke-fail-next-endpoint'},'${deskOrigin}');
        const beforeFailure=endpointEvents.length,failedEndpoint=await invoke(0);
        if(failedEndpoint.outcome!=='unknown')throw Error('Lost endpoint result was not reported as unknown: '+JSON.stringify(failedEndpoint));
        const failedRoute=endpointEvents.slice(beforeFailure).filter(item=>item.invocationId===failedEndpoint.invocation);
        if(failedRoute.length!==1||failedRoute[0].index!==0)throw Error('Invocation was not confined to its originating iframe: '+JSON.stringify(failedRoute));
        const survivingRoute=await invoke(1),survivingCalls=endpointEvents.filter(item=>item.invocationId===survivingRoute.invocation);
        if(survivingRoute.outcome!=='success'||survivingCalls.length!==1||survivingCalls[0].index!==1)throw Error('Independent Office binding did not route to its own endpoint: '+JSON.stringify({survivingRoute,survivingCalls}));
        const saveCase=async value=>{
          const savedPromise=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Echo Resource save was not observed')),5000);window.addEventListener('message',event=>{if(event.source!==resourceFrame.contentWindow||event.origin!=='${deskOrigin}')return;if(event.data?.type==='worker-smoke-case-saved'){clearTimeout(timer);resolve(event.data);}if(event.data?.type==='worker-smoke-resource-failure'){clearTimeout(timer);reject(Error(event.data.reason));}});});
          const storagePromise=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Embedded Echo setting did not refresh from storage')),5000);window.addEventListener('message',event=>{if(event.source!==frames[0].contentWindow||event.origin!=='${deskOrigin}')return;if(event.data?.type==='worker-smoke-storage-observed'){clearTimeout(timer);resolve(event.data);}});});
          resourceFrame.contentWindow.postMessage({type:'worker-smoke-set-case',value},'${deskOrigin}');
          const [saved,stored]=await Promise.all([savedPromise,storagePromise]);
          if(saved.value!==value||saved.selected!==value||stored.value!==value||stored.selected!==undefined)
            throw Error('Standalone Settings and hidden execution state diverged: '+JSON.stringify({saved,stored}));
        };
        await saveCase('lower');
        const afterSave=await invoke(0);if(afterSave.outcome!=='success'||afterSave.result?.text!=='mixed')throw Error('Invocation did not use standalone saved lower setting: '+JSON.stringify(afterSave));
        await saveCase('as-is');
        const asIs=await invoke(0);if(asIs.outcome!=='success'||asIs.result?.text!=='MiXeD')throw Error('Invocation did not use saved as-is setting: '+JSON.stringify(asIs));
        standalone.close();
        const afterStandaloneClose=await invoke(0);if(afterStandaloneClose.outcome!=='success'||afterStandaloneClose.result?.text!=='MiXeD')
          throw Error('Hidden Office execution stopped when the standalone Overview tab closed: '+JSON.stringify(afterStandaloneClose));
        frames[1].remove();
        const readyAfterRestart=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Desk did not restart after its last client reloaded')),10000);const listener=event=>{if(event.source!==frames[0].contentWindow||event.origin!=='${deskOrigin}'||event.data?.type!=='worker-smoke-ready')return;clearTimeout(timer);window.removeEventListener('message',listener);resolve(event.data.deskId);};window.addEventListener('message',listener);});
        frames[0].src='${deskOrigin}/pde/bridge?restart='+Date.now();
        const restartedDeskId=await readyAfterRestart;if(restartedDeskId!==deskIds[0])throw Error('Desk identity changed after last-view restart: '+restartedDeskId);
        channels[0]=await browser.attachFrame({office:offices[0],identity:officeIdentities[0],frame:frames[0],origin:'${deskOrigin}',desk:'echo',deskId:restartedDeskId,label:'Worker smoke 0',wire,offlineReconnect:true,approvalTimeoutMs:7000});
        const afterClose=await invoke(0);if(afterClose.outcome!=='success'||afterClose.result?.text!=='MiXeD')throw Error('Echo execution failed after standalone/peer close and Desk restart: '+JSON.stringify(afterClose));
        const echo2Origin='https://localhost:${deskHttpsPort}', waitReady=(view,origin)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Echo origin did not connect to SharedWorker')),10000);const listener=event=>{if(event.source!==view||event.origin!==origin||event.data?.type!=='worker-smoke-ready')return;clearTimeout(timer);window.removeEventListener('message',listener);resolve(event.data.deskId);};window.addEventListener('message',listener);}),
          waitResource=(view,origin)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Echo Resource did not mount at '+origin)),5000);const listener=event=>{if(event.source!==view||event.origin!==origin||event.data?.type!=='worker-smoke-ui-state')return;clearTimeout(timer);window.removeEventListener('message',listener);resolve(event.data);};window.addEventListener('message',listener);}),
          readCase=(view,origin)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Echo settings state was not rendered at '+origin)),5000);const listener=event=>{if(event.source!==view||event.origin!==origin||event.data?.type!=='worker-smoke-case-state')return;clearTimeout(timer);window.removeEventListener('message',listener);resolve(event.data);};window.addEventListener('message',listener);view.postMessage({type:'worker-smoke-read-case'},origin);});
        const echo2=window.open('about:blank','worker-smoke-echo2');if(!echo2)throw Error('Echo2 popup was blocked');
        const echo2Ready=waitReady(echo2,echo2Origin);echo2.location.href=echo2Origin+'/pde/bridge?worker-smoke=echo2';
        const echo2DeskId=await echo2Ready;if(echo2DeskId===deskIds[0])throw Error('Separate Echo2 origin reused the Echo Desk identity');
        const echo2Resource=waitResource(echo2,echo2Origin);echo2.location.href=echo2Origin+'/echo';
        const echo2ResourceState=await echo2Resource;if(!echo2ResourceState.resourceMounted||!echo2ResourceState.resourceAppVisible)throw Error('Echo2 did not mount its Resource page');
        const echo2Initial=await readCase(echo2,echo2Origin);if(echo2Initial.value!=='upper'||echo2Initial.selected!=='upper')throw Error('Echo2 did not have independent initial settings: '+JSON.stringify(echo2Initial));
        const echo2Saved=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Echo2 settings save was not observed')),5000);const listener=event=>{if(event.source!==echo2||event.origin!==echo2Origin||event.data?.type!=='worker-smoke-case-saved')return;clearTimeout(timer);window.removeEventListener('message',listener);resolve(event.data);};window.addEventListener('message',listener);});
        echo2.postMessage({type:'worker-smoke-set-case',value:'lower'},echo2Origin);const echo2Save=await echo2Saved;
        if(echo2Save.value!=='lower'||echo2Save.selected!=='lower')throw Error('Echo2 did not commit its independent lower setting: '+JSON.stringify(echo2Save));
        const echo=window.open('about:blank','worker-smoke-echo');if(!echo)throw Error('Echo popup was blocked');
        const echoReady=waitReady(echo,'${deskOrigin}');
        echo.location.href='${deskOrigin}/pde/bridge?worker-smoke=echo';const echoDeskId=await echoReady;
        if(echoDeskId!==deskIds[0])throw Error('Echo origin changed its Desk installation identity');
        const echoResource=waitResource(echo,'${deskOrigin}');echo.location.href='${deskOrigin}/echo';
        const echoResourceState=await echoResource;if(!echoResourceState.resourceMounted||!echoResourceState.resourceAppVisible)throw Error('Echo did not mount its Resource page');
        const echoState=await readCase(echo,'${deskOrigin}');if(echoState.value!=='as-is'||echoState.selected!=='as-is')throw Error('Echo settings changed when Echo2 was saved: '+JSON.stringify(echoState));
        const echoStillWorks=await invoke(0);if(echoStillWorks.outcome!=='success'||echoStillWorks.result?.text!=='MiXeD')throw Error('Echo invocation changed when Echo2 was saved: '+JSON.stringify(echoStillWorks));
        echo2.close();echo.close();
        for(const channel of channels)channel.close();
        const resetPopup=window.open('about:blank','worker-smoke-reset');if(!resetPopup)throw Error('Reset owner popup was blocked');
        const resetOwnerReady=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Standalone reset owner did not connect')),10000);const listener=event=>{if(event.source!==resetPopup||event.origin!=='${deskOrigin}')return;if(event.data?.type==='worker-smoke-ready'){clearTimeout(timer);window.removeEventListener('message',listener);resolve(event.data.deskId);}};window.addEventListener('message',listener);});
        resetPopup.location.href='${deskOrigin}/pde/installation?worker-smoke=reset';
        const resetDeskId=await resetOwnerReady;if(resetDeskId!==deskIds[0])throw Error('Reset owner did not share the active installation');
        const resetDone=new Promise((resolve,reject)=>{const seen=new Set();const timer=setTimeout(()=>reject(Error('Confirmed reset did not close both Desk views: '+JSON.stringify([...seen]))),10000);const listener=event=>{if(event.origin!=='${deskOrigin}'||event.data?.type!=='worker-smoke-reset-complete')return;const key=event.source===resetPopup?'standalone':event.source===frames[0].contentWindow?'iframe':null;if(!key)return;seen.add(key);if(seen.size===2){clearTimeout(timer);window.removeEventListener('message',listener);resolve();}};window.addEventListener('message',listener);});
        resetPopup.postMessage({type:'worker-smoke-reset'},'${deskOrigin}');await resetDone;
        const recreatedReady=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Desk did not initialize after confirmed reset')),10000);const listener=event=>{if(event.source!==frames[0].contentWindow||event.origin!=='${deskOrigin}'||event.data?.type!=='worker-smoke-ready')return;clearTimeout(timer);window.removeEventListener('message',listener);resolve(event.data.deskId);};window.addEventListener('message',listener);});
        frames[0].src='${deskOrigin}/pde/bridge?after-reset='+Date.now();
        const recreatedDeskId=await recreatedReady;if(recreatedDeskId===deskIds[0])throw Error('Confirmed reset retained the previous Desk identity');
        resetPopup.close();
        await report('PASS:two shared Desk views; distinct Echo/Echo2 identities and settings; Gate trust; upper/lower/as-is; originating Office routing/no fallback; close/restart persistence; confirmed reset and fresh identity');
      }catch(error){await report('FAIL:'+progress+':'+String(error?.stack??error));}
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
