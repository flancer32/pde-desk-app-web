import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root=new URL('../../',import.meta.url);
test('shared PDE administration is decomposed by owner responsibility',async()=>{
    const [source,template,layout,router]=await Promise.all([
        readFile(new URL('web/pdePages.mjs',root),'utf8'),readFile(new URL('tmpl/web/pages.html',root),'utf8'),
        readFile(new URL('tmpl/web/layout.html',root),'utf8'),readFile(new URL('web/router.mjs',root),'utf8')]);
    const routes=['/pde/access','/pde/connections','/pde/activity','/pde/installation'];
    for(const route of routes){assert.ok(source.includes(route));assert.ok(template.includes(route));assert.ok(router.includes(route));}
    assert.match(source,/saveDefaultExposition/);assert.match(source,/mountPolicyEditor/);assert.match(source,/mountDiagnostics/);
    assert.match(layout,/Connections/);assert.match(layout,/Access/);assert.match(layout,/Installation/);
    assert.doesNotMatch(source,/Approve Gate key|Public Gate key as JSON|\/pde\/(?:about|dashboard|connect|settings|monitor)(?:['"/])/);
    assert.doesNotMatch(router,/\/pde\/(?:about|dashboard|connect|settings|monitor)(?:['"/])/);
    assert.doesNotMatch(source,/\/own\//,'PDE administration does not load Resource assets');
});
