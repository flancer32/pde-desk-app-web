import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveOfficeContext} from '../../web/officeContext.mjs';

const officeA='123e4567-e89b-42d3-a456-426614174000';
const officeB='123e4567-e89b-42d3-a456-426614174001';
const attachments=[
    {office:officeA,desk:'echo',label:'Echo',origin:'https://echo.example'},
    {office:officeB,desk:'telegram',label:'Telegram',origin:'https://telegram.example'},
];

test('no Office selector keeps the ordinary standalone Desk context',()=>{
    assert.deepEqual(resolveOfficeContext({search:'',attachments}),{status:'available',scope:'standalone',office:null,attachment:null});
});

test('a canonical Office selector chooses only the matching locally saved relationship',()=>{
    assert.deepEqual(resolveOfficeContext({search:`?office=${officeB}`,attachments}),{
        status:'available',scope:'office',office:officeB,attachment:attachments[1],
    });
});

test('unknown Office selection remains unavailable and cannot fall back to standalone',()=>{
    assert.deepEqual(resolveOfficeContext({search:'?office=123e4567-e89b-42d3-a456-426614174099',attachments}),{
        status:'unavailable',scope:'office',office:'123e4567-e89b-42d3-a456-426614174099',attachment:null,
    });
});

test('duplicate and malformed Office selectors are rejected explicitly',()=>{
    for (const search of [`?office=${officeA}&office=${officeB}`,'?office=not-a-uuid','?office='])
        assert.deepEqual(resolveOfficeContext({search,attachments}),{status:'invalid',scope:'office',office:null,attachment:null});
});

test('the URL selector never creates a local attachment or authority record',()=>{
    /** @type {any[]} */ const empty=[];
    const result=resolveOfficeContext({search:`?office=${officeA}`,attachments:empty});
    assert.equal(result.status,'unavailable');
    assert.deepEqual(empty,[]);
});

