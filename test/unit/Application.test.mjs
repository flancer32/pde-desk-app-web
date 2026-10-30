import test from 'node:test';
import assert from 'node:assert/strict';
import Application,{__deps__} from '../../src/Application.mjs';
test('Application dependencies use public Wire/Core module contracts',()=>{
    const component = new Application({wireModule:{},deskModule:{}});
    assert.equal(typeof component.start,'function');
    assert.equal(__deps__.default.deskModule,'npm:@flancer32/pde-desk-core');
});
