import test from 'node:test';
import assert from 'node:assert/strict';
import {formatTime} from '../../web/formatTime.mjs';

test('formats timestamps consistently in UTC',()=>{
    assert.equal(formatTime('2026-01-02T03:04:05Z'),'2026/01/02 03:04:05 UTC');
    assert.equal(formatTime('invalid'),'Not available');
});
