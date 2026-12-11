import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root=new URL('../../',import.meta.url);
test('shared PDE administration is decomposed by owner responsibility',async()=>{
    const [source,template,layout,router,routeSource,access,connections,activity,installation,assets,developmentHost,productionHost]=await Promise.all([
        readFile(new URL('web/pdePages.mjs',root),'utf8'),readFile(new URL('tmpl/web/pages.html',root),'utf8'),
        readFile(new URL('tmpl/web/layout.html',root),'utf8'),readFile(new URL('web/router.mjs',root),'utf8'),
        readFile(new URL('src/Routes.mjs',root),'utf8'),readFile(new URL('web/pdeAccessPage.mjs',root),'utf8'),
        readFile(new URL('web/pdeConnectionsPage.mjs',root),'utf8'),readFile(new URL('web/pdeActivityPage.mjs',root),'utf8'),
        readFile(new URL('web/pdeInstallationPage.mjs',root),'utf8'),readFile(new URL('src/Assets.mjs',root),'utf8'),
        readFile(new URL('src/DevelopmentHost.mjs',root),'utf8'),readFile(new URL('src/ProductionHost.mjs',root),'utf8')]);
    const routePaths=['/pde/access','/pde/connections','/pde/activity','/pde/installation'];
    for(const route of routePaths){assert.ok(template.includes(route));assert.ok(routeSource.includes(route));}
    assert.match(source,/mountPdeAccessPage/);assert.match(source,/mountPdeConnectionsPage/);
    assert.match(source,/mountPdeActivityPage/);assert.match(source,/mountPdeInstallationPage/);
    assert.match(access,/includeDefaultPolicy:true/);assert.match(access,/mountPolicyEditor/);assert.match(connections,/removeGateTrust/);
    assert.match(connections,/removeOfficeAttachment/);assert.match(activity,/mountDiagnostics/);assert.match(installation,/resetDeskInstallation/);
    assert.match(router,/from '\.\.\/src\/Routes\.mjs'/);assert.match(developmentHost,/routes:'Pde_Desk_Web_Routes\$'/);
    assert.match(productionHost,/routes:'Pde_Desk_Web_Routes\$'/);
    for(const file of ['pdePageView.mjs','pdeAccessPage.mjs','pdeConnectionsPage.mjs','pdeActivityPage.mjs','pdeInstallationPage.mjs'])
        assert.ok(assets.includes(file));
    assert.match(assets,/prefix:'\/pde\/desk\/src\/'/);
    assert.match(layout,/Connections/);assert.match(layout,/Access/);assert.match(layout,/Installation/);
    assert.doesNotMatch(source,/Approve Gate key|Public Gate key as JSON|\/pde\/(?:about|dashboard|connect|settings|monitor)(?:['"/])/);
    assert.doesNotMatch(router,/\/pde\/(?:about|dashboard|connect|settings|monitor)(?:['"/])/);
    assert.equal((routeSource.match(/'\/pde\//g)||[]).length,4,'each PDE admin route is declared once');
    assert.doesNotMatch(source,/['"]\/pde\/(access|connections|activity|installation)/);
    assert.doesNotMatch(router,/['"]\/pde\/(access|connections|activity|installation)/);
    assert.doesNotMatch(developmentHost,/['"]\/pde\/(access|connections|activity|installation)/);
    assert.doesNotMatch(productionHost,/['"]\/pde\/(access|connections|activity|installation)/);
    assert.doesNotMatch(source,/\/own\//,'PDE administration does not load Resource assets');
});
