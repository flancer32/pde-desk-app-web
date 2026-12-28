import test from 'node:test';
import assert from 'node:assert/strict';
import Csp from '../../src/Csp.mjs';

const csp = Csp();

test('Resource CSP defaults to no additional sources',()=>{
    assert.deepEqual(csp.resourceSources(),{script:'',connect:'',connectOrigins:'',frame:''});
});

test('Resource CSP accepts only the supported narrow extensions',()=>{
    assert.deepEqual(csp.resourceSources({wasmUnsafeEval:true,connectWebSocketOrigins:['wss://socket.example']}),
        {script:"'wasm-unsafe-eval'",connect:'wss://socket.example',connectOrigins:'',frame:''});
});

test('Resource CSP accepts only exact HTTPS connect origins',()=>{
    assert.deepEqual(csp.resourceSources({connectOrigins:['https://accounts.spotify.com','https://api.spotify.com']}),
        {script:'',connect:'',connectOrigins:'https://accounts.spotify.com https://api.spotify.com',frame:''});
    const seventeenOrigins = Array.from({length:17}, (_, index) => `https://api-${index}.example`);
    assert.equal(csp.resourceSources({connectOrigins:seventeenOrigins}).connectOrigins, seventeenOrigins.join(' '));
});

test('Resource CSP permits same-origin frames only when explicitly requested',()=>{
    assert.deepEqual(csp.resourceSources({sameOriginFrames:true}),{script:'',connect:'',connectOrigins:'',frame:"'self'"});
});

test('Resource CSP rejects directives and unsafe WebSocket sources',()=>{
    for (const value of [
        {unsafeEval:true},
        {wasmUnsafeEval:'true'},
        {sameOriginFrames:'true'},
        {connectOrigins:'https://api.example'},
        {connectOrigins:['http://api.example']},
        {connectOrigins:['https://*.example']},
        {connectOrigins:['https://api.example/path']},
        {connectOrigins:['https://api.example','https://api.example']},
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
