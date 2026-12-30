import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {applyResourceNavigation} from '../../web/pdePages.mjs';

const root=new URL('../../',import.meta.url);
test('shared PDE administration is decomposed by owner responsibility',async()=>{
    const [source,template,layout,menu,css,pageView,router,routeSource,overview,access,connections,activity,installation,assets,developmentHost,productionHost]=await Promise.all([
        readFile(new URL('web/pdePages.mjs',root),'utf8'),readFile(new URL('tmpl/web/pages.html',root),'utf8'),
        readFile(new URL('tmpl/web/layout.html',root),'utf8'),readFile(new URL('web/menu.mjs',root),'utf8'),
        readFile(new URL('web/desk.css',root),'utf8'),readFile(new URL('web/pdePageView.mjs',root),'utf8'),
        readFile(new URL('web/router.mjs',root),'utf8'),
        readFile(new URL('src/Routes.mjs',root),'utf8'),readFile(new URL('web/pdeOverviewPage.mjs',root),'utf8'),
        readFile(new URL('web/pdeAccessPage.mjs',root),'utf8'),
        readFile(new URL('web/pdeConnectionsPage.mjs',root),'utf8'),readFile(new URL('web/pdeActivityPage.mjs',root),'utf8'),
        readFile(new URL('web/pdeInstallationPage.mjs',root),'utf8'),readFile(new URL('src/Assets.mjs',root),'utf8'),
        readFile(new URL('src/DevelopmentHost.mjs',root),'utf8'),readFile(new URL('src/ProductionHost.mjs',root),'utf8')]);
    const routePaths=['/pde/overview','/pde/access','/pde/connections','/pde/activity','/pde/installation'];
    for(const route of routePaths){assert.ok(template.includes(route));assert.ok(routeSource.includes(route));}
    assert.match(source,/mountPdeOverviewPage/);
    assert.match(source,/mountOfficeSelector/);
    assert.match(source,/mountPdeAccessPage/);assert.match(source,/mountPdeConnectionsPage/);
    assert.match(source,/mountPdeActivityPage/);assert.match(source,/mountPdeInstallationPage/);
    assert.match(overview,/readLocalInstallation/);assert.match(overview,/Gate Permission, live Office connectivity and Resource readiness are separate facts/);
    assert.doesNotMatch(overview,/mountOfficeRecoverySelector/);
    assert.doesNotMatch(overview,/Manage access|Open \$\{resource/);
    assert.match(access,/includeDefaultPolicy:true/);assert.match(access,/mountPolicyEditor/);assert.match(connections,/removeGateTrust/);
    assert.match(connections,/removeOfficeAttachment/);assert.match(connections,/mountDiagnostics/);assert.doesNotMatch(activity,/mountDiagnostics/);
    assert.match(activity,/resource\.result/);assert.match(activity,/observations do not verify their Office attribution/);
    for(const page of [connections,activity,installation])assert.doesNotMatch(page,/mountOfficeRecoverySelector/);
    assert.match(connections,/Office identifier:.*attachment\.office/);assert.match(connections,/Selected Office settings/);
    assert.match(installation,/resetDeskInstallation/);
    assert.match(router,/from '\.\.\/src\/Routes\.mjs'/);assert.match(developmentHost,/routes:'Pde_Desk_Web_Routes\$'/);
    assert.match(productionHost,/routes:'Pde_Desk_Web_Routes\$'/);
    for(const file of ['pdePageView.mjs','pdeOverviewPage.mjs','pdeAccessPage.mjs','pdeConnectionsPage.mjs','pdeActivityPage.mjs','pdeInstallationPage.mjs'])
        assert.ok(assets.includes(file));
    assert.match(assets,/prefix:'\/pde\/desk\/src\/'/);
    assert.match(layout,/aria-label="Open navigation"/);assert.match(layout,/aria-controls="desk-pages-nav"/);
    assert.match(layout,/aria-label="Resource-specific links"/);assert.match(layout,/aria-label="AI access"/);
    assert.match(layout,/<span>Home<\/span>/);assert.match(layout,/<span>Overview<\/span>/);assert.match(layout,/<span>Settings<\/span>/);
    for(const label of ['Overview','Access','Activity','Settings'])assert.match(layout,new RegExp(`<span>${label}<\\/span>`));
    assert.match(layout,/desk-nav-icon/);assert.match(layout,/block help_links/);
    assert.ok(layout.indexOf('<span>Home</span>')<layout.indexOf('aria-label="Resource-specific links"'));
    assert.ok(layout.indexOf('aria-label="Resource-specific links"')<layout.indexOf('aria-label="AI access"'));
    assert.ok(layout.indexOf('aria-label="AI access"')<layout.indexOf('aria-label="Help"'));
    assert.doesNotMatch(layout,/context_links/);
    assert.doesNotMatch(layout,/data-desk-route="\/pde\/installation"/);
    assert.match(menu,/Escape/);assert.match(menu,/Close navigation/);assert.match(css,/--desk-control-height/);
    assert.doesNotMatch(css,/desk-nav-ai\s*\{[^}]*display:\s*none/);
    assert.match(css,/\.desk-card/);assert.match(css,/\.desk-button/);assert.match(pageView,/desk-status/);
    assert.match(pageView,/Unknown Office selection/);assert.match(css,/\.pde-office-context/);
    assert.doesNotMatch(source,/Approve Gate key|Public Gate key as JSON|\/pde\/(?:about|dashboard|connect|settings|monitor)(?:['"/])/);
    assert.doesNotMatch(router,/\/pde\/(?:about|dashboard|connect|settings|monitor)(?:['"/])/);
    assert.equal((routeSource.match(/'\/pde\//g)||[]).length,5,'each PDE admin route is declared once');
    assert.doesNotMatch(source,/['"]\/pde\/(access|connections|activity|installation)/);
    assert.doesNotMatch(router,/['"]\/pde\/(access|connections|activity|installation)/);
    assert.doesNotMatch(developmentHost,/['"]\/pde\/(access|connections|activity|installation)/);
    assert.doesNotMatch(productionHost,/['"]\/pde\/(access|connections|activity|installation)/);
    assert.doesNotMatch(source,/\/own\//,'PDE administration does not load Resource assets');
});

test('PDE mounting preserves a Resource navigation fragment supplied by the application',()=>{
    const hrefs=[];
    const links=[{setAttribute:(name,value)=>hrefs.push([name,value])}];
    const root={querySelectorAll:selector=>selector==='[data-resource-entry]'?links:[]};
    applyResourceNavigation(root,{entrypoint:'/',navigationEntryPoint:'/#echo-preview'});
    assert.deepEqual(hrefs,[['href','/#echo-preview']]);
});
