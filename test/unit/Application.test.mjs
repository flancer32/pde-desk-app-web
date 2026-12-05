import test from 'node:test';
import assert from 'node:assert/strict';
import Application,{__deps__} from '../../src/Application.mjs';
test('Application dependencies use public Wire/Core module contracts',()=>{
    const component = Application({createWire(){},createDesk(){},createDeskApplication(){},logger:{forSource(){return {info(){},error(){}};}}});
    assert.equal(typeof component.start,'function');
    assert.equal(__deps__.default.createDesk,'Pde_Desk_Core_Desk__createDesk');
});
