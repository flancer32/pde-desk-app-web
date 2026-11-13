import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadinessGate} from '../../web/readiness.mjs';

test('Desk handoff waits for Runtime, Resource readiness and completed mount, then reveals once', () => {
    let reveals=0;
    const gate=createReadinessGate(()=>{reveals++;});
    gate.presentationReady();
    gate.mountComplete();
    assert.equal(reveals,0);
    gate.runtimeReady();
    assert.equal(reveals,1);
    gate.runtimeReady();
    gate.presentationReady();
    gate.mountComplete();
    assert.equal(reveals,1);
});
test('Desk handoff does not reveal on an incomplete Resource presentation', () => {
    let reveals=0;
    const gate=createReadinessGate(()=>{reveals++;});
    gate.runtimeReady();
    gate.mountComplete();
    assert.equal(reveals,0);
});
