import test from 'node:test';
import assert from 'node:assert/strict';
import Csp from '../../src/Csp.mjs';

const csp = Csp();

test('Resource CSP defaults to no additional sources',()=>{
    assert.deepEqual(csp.resourceSources(),{script:'',connect:'',frame:''});
});

test('Resource CSP accepts only the supported narrow extensions',()=>{
    assert.deepEqual(csp.resourceSources({wasmUnsafeEval:true,connectWebSocketOrigins:['wss://socket.example']}),
        {script:"'wasm-unsafe-eval'",connect:'wss://socket.example',frame:''});
});

test('Resource CSP permits same-origin frames only when explicitly requested',()=>{
    assert.deepEqual(csp.resourceSources({sameOriginFrames:true}),{script:'',connect:'',frame:"'self'"});
});

test('Resource CSP rejects directives and unsafe WebSocket sources',()=>{
    for (const value of [
        {unsafeEval:true},
        {wasmUnsafeEval:'true'},
        {sameOriginFrames:'true'},
        {connectWebSocketOrigins:'wss://socket.example'},
        {connectWebSocketOrigins:['https://socket.example']},
        {connectWebSocketOrigins:['wss://*.example']},
        {connectWebSocketOrigins:['wss://socket.example/path']},
        {connectWebSocketOrigins:['wss://socket.example','wss://socket.example']},
        Object.assign(Object.create({wasmUnsafeEval:true}),{}),
    ]) assert.throws(()=>csp.resourceSources(value));
    const symbolConfig = {[Symbol('unsafe')]:true};
    assert.throws(()=>csp.resourceSources(symbolConfig));
});
