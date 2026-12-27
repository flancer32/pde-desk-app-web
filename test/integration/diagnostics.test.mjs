import test from 'node:test';
import assert from 'node:assert/strict';
import {appendLocalDiagnosticEvent,createDiagnosticsBuffer,createDiagnosticsWriter,recordLocalDiagnostic,setDiagnosticRelay,readLocalDiagnostics} from '../../web/diagnostics.mjs';
import {requireCommandAuthority} from '../../web/runtime-command-admission.mjs';
import {createContainer,createWire} from '../Runtime.mjs';

const now=()=>Date.parse('2026-12-03T12:00:00.000Z');

test('diagnostic buffer keeps only allowlisted metadata and reports its effective partition scope',()=>{
    const buffer=createDiagnosticsBuffer({now});
    assert.equal(buffer.append({source:'Pde_Desk_Core_Desk',level:'info',message:'Invocation completed at Desk',
        time:'2026-12-03T11:59:00.000Z',data:{stage:'invocation.response',outcome:'success',
            diagnosticId:'333e4567-e89b-42d3-a456-426614174000',invocationId:'trace-ref-0001',
            messageId:'secret-message',operation:'secret-operation',arguments:{token:'secret-token'}}}),true);
    assert.deepEqual(buffer.read(),{status:'available',scope:'effective-sharedworker-partition',retentionMs:259200000,
        maxRecords:500,records:[{time:'2026-12-03T11:59:00.000Z',component:'desk.runtime',level:'info',
            stage:'invocation.response',outcome:'success',diagnosticId:'333e4567-e89b-42d3-a456-426614174000',invocationId:'trace-ref-0001'}]});
});

test('diagnostic buffer rejects unknown sources and does not retain attacker-controlled stage or outcome values',()=>{
    const buffer=createDiagnosticsBuffer({now});
    assert.equal(buffer.append({source:'Pde_Desk_Core_Desk',level:'error',message:'secret',
        data:{stage:'secret-stage',outcome:'secret-outcome',messageId:'secret'}}),false);
    assert.equal(buffer.append({source:'Pde_Desk_Web_Attachment',level:'info',message:'secret',
        data:{component:'desk.offline-reconnect',stage:'request',outcome:'refused',reason:'saved-attachment-mismatch',
            office:'secret-office',origin:'https://secret.example'}}),true);
    assert.deepEqual(buffer.read().records,[{time:new Date(now()).toISOString(),component:'desk.attachment',level:'info',
        stage:'request',outcome:'refused',reason:'saved-attachment-mismatch'}]);
});

test('Telegram lifecycle logging keeps only its closed source, phase, outcome and bounded safe facts',()=>{
    const buffer=createDiagnosticsBuffer({now});
    assert.equal(buffer.append({source:'Pde_Desk_Telegram_Application',level:'warn',message:'Telegram setup failed',
        time:'2026-12-03T11:59:00.000Z',data:{stage:'telegram.resource',outcome:'failed',phase:'setup: initialization_failed',
            subphase:'phone_session_finalization',reason:'client_construction_failed',diagnosticId:'telegram-attempt-01',errorName:'TypeError',elapsedMs:1234,
            phone:'+15555550123',token:'secret-token'}}),true);
    assert.deepEqual(buffer.read().records,[{time:'2026-12-03T11:59:00.000Z',component:'telegram',level:'warn',
        stage:'telegram.resource',outcome:'failed',reason:'client_construction_failed',diagnosticId:'telegram-attempt-01',
        errorName:'TypeError',phase:'setup: initialization_failed',subphase:'phone_session_finalization',elapsedMs:1234}]);
    assert.equal(buffer.append({source:'Pde_Desk_Telegram_Application',level:'info',data:{stage:'telegram.resource',
        outcome:'failed',phase:'unreviewed phase'}}),false);
    for(const subphase of ['qr_password_challenge','qr_password_verification']){
        assert.equal(buffer.append({source:'Pde_Desk_Telegram_Application',level:'info',data:{stage:'telegram.resource',
            outcome:'received',phase:'auth: qr_password_requested',subphase}}),true);
        assert.equal(buffer.read().records.at(-1).subphase,subphase);
    }
    assert.equal(buffer.append({source:'Pde_Desk_Telegram_Application',level:'info',data:{stage:'telegram.resource',
        outcome:'failed',phase:'setup: initialized',elapsedMs:86400001}}),true);
    assert.equal(buffer.read().records.at(-1).elapsedMs,undefined,'out-of-range durations are omitted');
    assert.equal(JSON.stringify(buffer.read()).includes('secret'),false);
});

test('Telegram diagnostic sanitizer retains the application’s safe error class names',()=>{
    const buffer=createDiagnosticsBuffer({now});
    for(const errorName of ['NotAllowedError','SecurityError','AbortError','NetworkError']){
        assert.equal(buffer.append({source:'Pde_Desk_Telegram_Application',level:'error',message:'safe error class',
            data:{stage:'telegram.resource',outcome:'failed',phase:'connect: failed',errorName}}),true);
        assert.equal(buffer.read().records.at(-1).errorName,errorName);
    }
});

test('Telegram diagnostics preserve emitted setup and CSP facts in the closed collection',()=>{
    const buffer=createDiagnosticsBuffer({now});
    assert.equal(buffer.append({source:'Pde_Desk_Telegram_Application',level:'info',data:{stage:'telegram.resource',outcome:'received',
        phase:'auth: challenge_requested',challenge:'password',mode:'interactive',session:'attached',available:false,
        unexpected:'private payload'}}),true);
    assert.equal(buffer.append({source:'Pde_Desk_Telegram_Application',level:'warn',data:{stage:'telegram.resource',outcome:'failed',
        phase:'csp: violation',directive:'script-src-elem',resource:'script',blockedOrigin:'https://cdn.example',
        blockedPath:'/private.js?token=hidden'}}),true);
    assert.deepEqual(buffer.read().records,[
        {time:new Date(now()).toISOString(),component:'telegram',level:'info',stage:'telegram.resource',outcome:'received',
            phase:'auth: challenge_requested',challenge:'password',mode:'interactive',session:'attached',available:false},
        {time:new Date(now()).toISOString(),component:'telegram',level:'warn',stage:'telegram.resource',outcome:'failed',
            phase:'csp: violation',directive:'script-src-elem',resource:'script',blockedOrigin:'https://cdn.example'},
    ]);
});

test('diagnostic buffer actively prunes expired records and enforces a record cap',()=>{
    let time=now();
    const buffer=createDiagnosticsBuffer({now:()=>time,maxRecords:2});
    /** @param {number} timestamp */ const record=timestamp=>({source:'Pde_Desk_Web_Document',level:'info',time:new Date(timestamp).toISOString(),data:{stage:'document.runtime',outcome:'connected'}});
    assert.equal(buffer.append(record(time+30000)),true);
    assert.equal(buffer.append(record(time-259200001)),true);
    assert.deepEqual(buffer.read().records.map(item=>item.time),[new Date(time+30000).toISOString()],
        'expired records are removed even when a newer record precedes them');
    assert.equal(buffer.append(record(time)),true);
    assert.equal(buffer.read().records.length,2);
    time+=259230001;
    assert.equal(buffer.read().status,'empty');
    assert.deepEqual(buffer.read().records,[]);
});

test('Desk invocation identifier is kept without imposing a UUID format',()=>{
    const buffer=createDiagnosticsBuffer({now});
    const diagnosticId='333e4567-e89b-42d3-a456-426614174000';
    const invocationId=crypto.randomUUID();
    assert.equal(buffer.append({source:'Pde_Desk_Core_Desk',level:'info',data:{stage:'invocation.response',outcome:'success',
        diagnosticId,invocationId}}),true);
    assert.equal(buffer.append({source:'Pde_Desk_Core_Desk',level:'info',data:{stage:'invocation.correlation',outcome:'eligible',
        diagnosticId,invocationId}}),true);
    assert.equal(buffer.append({source:'Pde_Desk_Core_Desk',level:'info',data:{stage:'invocation.correlation',outcome:'unavailable',
        causeCode:'UNRECOGNIZED_CAUSE',diagnosticId,invocationId}}),true);
    const records=buffer.read().records;
    assert.equal(records[0].invocationId,invocationId,'Core response construction preserves the existing Wire identifier');
    assert.equal(records[1].invocationId,invocationId,'Core correlation events preserve the same identifier');
    assert.equal(records[2].invocationId,invocationId,'Core events preserve the identifier alongside an unavailable cause');
    assert.equal(records[2].causeCode,undefined,'removed issuer-policy causes are not retained');
    assert.equal(buffer.append({source:'Pde_Desk_Core_Desk',level:'info',data:{stage:'invocation.correlation',outcome:'eligible',
        diagnosticId,invocationId:'not-a-uuid'}}),true);
    const unsafe=buffer.read().records.at(-1);
    assert.equal(unsafe.outcome,'eligible');
    assert.equal(unsafe.invocationId,'not-a-uuid','Wire invocation identifiers are preserved as strings without a UUID assumption');
    assert.equal(buffer.append({source:'Pde_Desk_Core_Desk',level:'info',data:{stage:'invocation.response',outcome:'success',
        diagnosticId,invocationId:'\ud800'}}),true);
    assert.equal(buffer.read().records.at(-1).invocationId,undefined,'malformed Unicode is omitted per the Wire string contract');
    assert.equal(buffer.append({source:'Pde_Desk_Core_Desk',level:'info',data:{stage:'invocation.response',outcome:'success',
        diagnosticId,invocationId:'x'.repeat(1025)}}),true);
    assert.equal(buffer.read().records.at(-1).invocationId,undefined,'oversized identifiers are omitted');
});

test('diagnostic relay sends only closed safe events and a failing writer never escapes',()=>{
    /** @type {any[]} */ const sent=[];
    setDiagnosticRelay(event=>sent.push(event));
    assert.equal(recordLocalDiagnostic({source:'Pde_Desk_Web_Document',level:'info',message:'safe',time:new Date().toISOString(),
        data:{stage:'document.runtime',outcome:'connected',view:'embedded',token:'secret-token',origin:'https://secret.example'}}),true);
    assert.equal(recordLocalDiagnostic({source:'Pde_Desk_Telegram_Application',level:'warn',message:'safe',time:new Date().toISOString(),
        data:{stage:'telegram.resource',outcome:'failed',phase:'setup: initialization_failed',token:'secret-token'}}),true);
    assert.deepEqual(Object.keys(sent.at(-1)).sort(),['component','level','outcome','phase','stage','time']);
    assert.equal(sent.at(-1).component,'telegram');
    assert.equal(JSON.stringify(sent).includes('secret'),false);
    assert.ok(readLocalDiagnostics().records.some(record=>record.view==='embedded'));
    const writer=createDiagnosticsWriter({write(){throw Error('writer failure with secret-token');}});
    assert.doesNotThrow(()=>writer.write({source:'Pde_Desk_Web_Document',level:'info',data:{stage:'document.runtime',outcome:'connected'}}));
    setDiagnosticRelay(null);
});

test('diagnostic reads are restricted to the standalone Desk client without adding mutation authority',()=>{
    assert.throws(()=>requireCommandAuthority({standalone:false},'readLocalDiagnostics',{}),/standalone Desk/);
    assert.doesNotThrow(()=>requireCommandAuthority({standalone:true},'readLocalDiagnostics',{}));
    assert.doesNotThrow(()=>requireCommandAuthority({standalone:true},'readLocalInstallation',{}));
});

test('SharedWorker ingress accepts closed document and Telegram facts and rejects forged Core events',()=>{
    const documentRecord={time:new Date().toISOString(),component:'document',level:'info',stage:'document.runtime',outcome:'connected',view:'embedded'};
    assert.equal(appendLocalDiagnosticEvent(documentRecord),true);
    assert.equal(appendLocalDiagnosticEvent({time:new Date().toISOString(),component:'telegram',level:'info',stage:'telegram.resource',
        outcome:'connected',phase:'connect: established'}),true,'SharedWorker accepts the closed Telegram event envelope');
    assert.equal(appendLocalDiagnosticEvent({time:new Date().toISOString(),component:'telegram',level:'warn',stage:'telegram.resource',
        outcome:'failed',phase:'csp: violation',directive:'connect-src',resource:'network',
        blockedOrigin:'https://example.test/private?token=hidden'}),true,'Worker accepts the rest of the event while dropping a non-origin URI');
    assert.equal(readLocalDiagnostics().records.findLast(record=>record.phase==='csp: violation')?.blockedOrigin,undefined,
        'SharedWorker ingress does not retain a path or query in the origin field');
    assert.equal(appendLocalDiagnosticEvent({...documentRecord,component:'desk.runtime',diagnosticId:'333e4567-e89b-42d3-a456-426614174000',
        stage:'invocation.correlation',outcome:'eligible',invocationId:'444e4567-e89b-42d3-a456-426614174000'}),false,
        'a document port cannot forge Desk Core correlation');
    assert.equal(appendLocalDiagnosticEvent({...documentRecord,unexpected:'large or private payload'}),false);
});

test('real Desk Core Echo invocation logs flow through TeqFW Log into the safe diagnostics collection',async()=>{
    const container=createContainer(),provider=await container.get('TeqFw_Log_Provider$');
    provider.policy.setRules({'*':'debug'});
    const createDesk=await container.get('Pde_Desk_Core_Desk__createDesk');
    const wire=await createWire({crypto:globalThis.crypto});
    const gate=await wire.createIdentity(),deskIdentity={...await wire.createIdentity(),deskId:crypto.randomUUID()};
    const office=crypto.randomUUID(),context={gate:gate.id,account:crypto.randomUUID(),consumer:crypto.randomUUID(),office,desk:'echo'};
    const adapters=[{operations:[{code:'call',definition:{format:'urn:pde:definition:json-schema:1',document:{description:'Echo',inputSchema:{type:'object'}}},
        async execute(/** @type {any} */ args){return {outcome:'execution-success',data:args,evidence:{origin:'desk',effects:'none',reason:'Echo complete'}};}}]}];
    const desk=createDesk({wire})({identity:deskIdentity,adapters,defaultExposition:['call'],logger:provider});
    await desk.attach({office,desk:'echo',label:'Echo'});
    await desk.trustGate(gate.publicJwk);
    const delivery={office,desk:'echo',communication:'channel-one'};
    desk.openCommunication(delivery);
    const invocationId='request-id:α/1';
    const request=wire.message('invocation.request',context,{deskId:deskIdentity.deskId,invocation:invocationId,operation:'call',arguments:{text:'sensitive-echo-payload'}});
    const compact=await wire.sign(request,gate);
    const responseCompact=await desk.receive(compact,delivery);
    const response=await wire.verify(responseCompact,deskIdentity.publicJwk);
    wire.correlate(response,request);
    assert.equal(response.body.outcome,'success');
    await new Promise(resolve=>setTimeout(resolve,0));
    const snapshot=readLocalDiagnostics();
    assert.equal(snapshot.scope,'effective-sharedworker-partition');
    assert.ok(snapshot.records.some(record=>record.component==='desk.runtime'&&record.stage==='runtime.initialize'));
    assert.ok(snapshot.records.some(record=>record.component==='desk.runtime'&&record.stage==='invocation.response'),
        'the installed Core emits a response-stage diagnostic for the real signed Echo request');
    assert.equal(snapshot.records.find(record=>record.component==='desk.runtime'&&record.stage==='invocation.response')?.invocationId,invocationId,
        'the exact Wire identifier is retained from the real Core response-stage log');
    assert.doesNotMatch(JSON.stringify(snapshot.records),/sensitive-echo-payload|\bcall\b/,
        'payload and Operation code are absent');
});

test('Discovery diagnostics retain bounded cause and measurements without catalogue data',()=>{
    const buffer=createDiagnosticsBuffer({now});
    const messageId='333e4567-e89b-42d3-a456-426614174000';
    for(const [stage,outcome] of [['discovery.response','succeeded'],['discovery.response.validation','failed'],['discovery.response.signing','failed']]){
        assert.equal(buffer.append({source:'Pde_Desk_Core_Desk',level:'info',data:{stage,outcome,messageId,
            causeCode:'WIRE_TOKEN_LIMIT',operationCount:382,durationMs:5,actualCount:100001,limitCount:100000,
            actualBytes:-1,limitBytes:Infinity,secret:'sensitive-value',definition:{secret:'private-catalogue'}}}),true);
    }
    const records=buffer.read().records;
    assert.equal(records.length,3);
    for(const record of records){
        assert.equal(record.causeCode,'WIRE_TOKEN_LIMIT');assert.equal(record.operationCount,382);
        assert.equal(record.messageId,messageId);assert.equal(record.actualCount,100001);
        assert.equal(record.limitCount,100000);assert.equal(record.durationMs,5);
        assert.equal(record.actualBytes,undefined);assert.equal(record.limitBytes,undefined);
        assert.doesNotMatch(JSON.stringify(record),/sensitive-value|private-catalogue/);
    }
    const other=createDiagnosticsBuffer({now});
    assert.equal(other.append({source:'Pde_Desk_Core_Desk',level:'error',data:{stage:'invocation.response',outcome:'failed',
        messageId,operationCount:3,causeCode:'WIRE_TOKEN_LIMIT'}}),true);
    assert.equal(other.read().records[0].messageId,undefined);
    assert.equal(other.read().records[0].causeCode,undefined);
    assert.equal(other.read().records[0].operationCount,undefined);
});

test('Discovery event survives the worker writer and closed event ingress',()=>{
    const messageId='333e4567-e89b-42d3-a456-426614174000';
    assert.equal(recordLocalDiagnostic({source:'Pde_Desk_Core_Desk',level:'error',data:{stage:'discovery.response.signing',
        outcome:'failed',messageId,causeCode:'WIRE_COMPACT_TOO_LARGE',actualBytes:110,limitBytes:100,operationCount:2}}),true);
    assert.ok(readLocalDiagnostics().records.some(record=>record.messageId===messageId&&record.actualBytes===110&&record.causeCode==='WIRE_COMPACT_TOO_LARGE'));
});
