import test from 'node:test';
import assert from 'node:assert/strict';
import {echoAdapter} from '../../lib/echo.mjs';
import {echoDefinition} from '../../lib/echo-definition.mjs';
test('shared Echo adapter retains Definition and accepts only the exact text object', async () => {
    const operation = echoAdapter.operations[0];
    assert.equal(operation.code, 'call'); assert.equal(operation.definition, echoDefinition);
    for (const args of [null, [], ['text'], '', 1, true, {}, {text: 1}, {text: null}, {text: 'ok', extra: true}]) {
        const result = await operation.execute(args, {invocationId: 'test'});
        assert.equal(result.outcome, 'not-executed'); assert.equal(result.evidence.effects, 'none');
    }
    for (const text of ['', 'Hello\nПривет']) {
        const args = {text}, result = await operation.execute(args, {invocationId: 'test'});
        assert.equal(result.outcome, 'execution-success');
        if (result.outcome === 'execution-success') {assert.deepEqual(result.data, args); assert.notEqual(result.data, args);}
    }
});
