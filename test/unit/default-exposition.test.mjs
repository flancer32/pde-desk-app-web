import test from 'node:test';
import assert from 'node:assert/strict';
import {synchronizeDefaultExposition} from '../../web/default-exposition.mjs';

test('synchronizing attachment defaults preserves existing Consumer Policies', async()=>{
    const state = {attachments:[{office:'office',defaultExposition:['get_me']}],consumers:[
        {consumer:'nonempty',policy:['get_me']},{consumer:'empty',policy:[]},
    ]};
    /** @type {{office:string;codes:string[]}[]} */ const calls = [];
    /** @type {{snapshot:()=>typeof state;setDefaultExposition:(office:string,codes:string[])=>Promise<void>}} */
    const desk = {snapshot:()=>structuredClone(state),setDefaultExposition:async(office,codes)=>{
        calls.push({office,codes}); state.attachments[0].defaultExposition=[...codes];
    }};
    await synchronizeDefaultExposition(desk,['send_text','get_me'],true);
    assert.deepEqual(calls,[{office:'office',codes:['get_me','send_text']}]);
    assert.deepEqual(state.consumers.map(item=>item.policy),[['get_me'],[]]);
});

test('synchronizing an already current attachment is a no-op', async()=>{
    let calls = 0;
    await synchronizeDefaultExposition({snapshot:()=>({attachments:[{office:'office',defaultExposition:['get_me','send_text']}]}),
        setDefaultExposition:async()=>{calls++;}},['send_text','get_me'],true);
    assert.equal(calls,0);
});

test('generic attachments stay unchanged without explicit Resource opt-in', async()=>{
    let calls = 0;
    await synchronizeDefaultExposition({snapshot:()=>({attachments:[{office:'office',defaultExposition:['get_me']}]}),
        setDefaultExposition:async()=>{calls++;}},['send_text','get_me']);
    assert.equal(calls,0);
});
