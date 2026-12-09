import {test,expect,type Page} from '@playwright/test';
import {fixtureReport as report,fixtureAllowedRoots,fixtureValues,fixtureSection} from '../../src/lib/synthetic/workspace';
async function mock(page:Page,role:string){
 const calls:string[]=[];
 await page.route('**/api/v1/workspace/**/report?*',async route=>{
  const url=new URL(route.request().url()),root=url.searchParams.get('rootId')!;calls.push(root);
  const allowed=fixtureAllowedRoots(role);
  if(!allowed.includes(root)){await route.fulfill({status:404,json:{}});return}
  await route.fulfill({json:report(root,fixtureValues[root],url.searchParams.get('geometryMode')==='NONE'?'NONE':'FULL')});
 });
 return calls;
}
test('national can drill county then subcounty and return to national',async({page})=>{
 const calls=await mock(page,'national');await page.goto('/test/browser/fixture.html?role=national');
 await expect(page.getByRole('heading',{name:'National intelligence overview'})).toBeVisible();
 await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kenya');await expect(page.getByTestId('scope-map')).toHaveAttribute('data-feature-count','2');
 await page.getByRole('button',{name:'Explore Kiambu',exact:true}).click();
 await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kiambu');await expect(page.getByRole('button',{name:'Explore Nairobi',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Explore Kikuyu',exact:true}).click();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kikuyu');await expect(page.getByTestId('scope-map')).toHaveAttribute('data-feature-count','0');
 await expect(page.getByText('Demonstration school',{exact:true})).toBeVisible();await page.getByRole('button',{name:'National overview',exact:true}).click();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kenya');expect(calls).toContain('kenya');
});
test('county starts at county and never requests national or another county',async({page})=>{
 const calls=await mock(page,'county');await page.goto('/test/browser/fixture.html?role=county');
 await expect(page.getByRole('heading',{name:'County intelligence overview'})).toBeVisible();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kiambu');await expect(page.getByRole('button',{name:'National overview',exact:true})).toHaveCount(0);await expect(page.getByText('Nairobi',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Explore Kikuyu',exact:true}).click();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kikuyu');await page.getByRole('button',{name:'County overview',exact:true}).click();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kiambu');expect(calls.every(c=>['kiambu','kikuyu'].includes(c))).toBeTruthy();
});
test('subcounty starts at assigned subcounty, no parent breadcrumb or sibling data',async({page})=>{
 const calls=await mock(page,'subcounty');await page.goto('/test/browser/fixture.html?role=subcounty');
 await expect(page.getByRole('heading',{name:'Sub-county intelligence overview'})).toBeVisible();await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kikuyu');await expect(page.getByText('Kiambu',{exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Explore Kiambu',exact:true})).toHaveCount(0);expect(calls.every(c=>c==='kikuyu')).toBeTruthy();
 await page.getByRole('button',{name:'Explore Demonstration school',exact:true}).click();await expect(page.getByRole('heading',{name:'Institution profile',exact:true})).toBeVisible();await expect(page.getByTestId('scope-map')).toHaveCount(0);await expect(page.getByText('Kiambu',{exact:true})).toHaveCount(0);expect(calls.every(c=>['kikuyu','school'].includes(c))).toBeTruthy();
});
test('TSC receives only workforce navigation and required staffing dimensions',async({page})=>{
 const calls=await mock(page,'tsc');await page.goto('/test/browser/fixture.html?role=tsc');
 await expect(page.getByRole('button',{name:'Learners',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Workforce',exact:true})).toBeVisible();
 await page.getByLabel('Staff category *',{exact:true}).fill('ALL');
 await expect(page.getByTestId('scope-map')).toHaveAttribute('data-root-id','kiambu');expect(calls.every(c=>c==='kiambu')).toBeTruthy();
});
test('changing filters removes previous report before slower response arrives',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const url=new URL(route.request().url()),v=url.searchParams.get('publicationVersion');if(v==='2')await new Promise(r=>setTimeout(r,800));await route.fulfill({json:report('kiambu',v==='2'?777:200)})});
 await page.goto('/test/browser/fixture.html?role=county');await expect(page.getByTestId('scope-map')).toBeVisible();
 await page.getByLabel('Publication',{exact:true}).selectOption('2');await expect(page.getByTestId('scope-map')).toHaveCount(0);await expect(page.getByRole('status')).toContainText('Loading authorised intelligence');await expect(page.getByTestId('scope-map')).toBeVisible();await expect(page.locator('.kpi').first()).toContainText('777');
});

test('reselecting current overview preserves the current report',async({page})=>{await mock(page,'county');await page.goto('/test/browser/fixture.html?role=county');await expect(page.getByTestId('scope-map')).toBeVisible();await page.getByRole('button',{name:'County overview',exact:true}).click();await expect(page.getByTestId('scope-map')).toBeVisible();await page.getByRole('button',{name:'Learners',exact:true}).click();await expect(page.getByTestId('scope-map')).toBeVisible();});

test('freshness denial removes previous data without a fixture fallback',async({page})=>{
 await mock(page,'county');let denied=false;
 await page.route('**/api/v1/workspace/**/sections/freshness?*',async route=>{
 const url=new URL(route.request().url());expect(url.pathname).toContain('/workspace/county/sections/freshness');expect(url.searchParams.get('rootId')).toBe('kiambu');
 await route.fulfill(denied?{status:404,json:{}}:{json:fixtureSection('kiambu','freshness')});
 });
 await page.goto('/test/browser/fixture.html?role=county');
 await page.getByRole('button',{name:'Data freshness',exact:true}).click();
 await expect(page.getByText('DEMO-ENROLMENT',{exact:true})).toBeVisible();
 denied=true;await page.getByLabel('Publication',{exact:true}).selectOption('2');
 await expect(page.getByRole('alert')).toContainText('no longer available');
 await expect(page.getByText('DEMO-ENROLMENT',{exact:true})).toHaveCount(0);
});
test('mobile map and register stay within viewport',async({page})=>{
 await page.setViewportSize({width:390,height:844});await mock(page,'subcounty');await page.goto('/test/browser/fixture.html?role=subcounty');
 await expect(page.getByTestId('scope-map')).toBeVisible();await page.getByRole('button',{name:'Open navigation'}).click();await expect(page.getByRole('button',{name:'Sub-county overview',exact:true})).toBeVisible();await page.getByRole('button',{name:'Close navigation',exact:true}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('register-only mode avoids geographic geometry and preserves scope',async({page})=>{
 const calls=await mock(page,'county');await page.goto('/test/browser/fixture.html?role=county');
 await expect(page.getByTestId('scope-map')).toBeVisible();
 await page.getByLabel('Display mode').selectOption('NONE');
 await expect(page.getByText('Table-only mode',{exact:true})).toBeVisible();
 await expect(page.getByTestId('scope-map')).toHaveCount(0);
 await page.getByRole('button',{name:'Explore Kikuyu',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Sub-county intelligence overview'})).toBeVisible();
 await expect(page.getByText('Table-only mode',{exact:true})).toBeVisible();
 expect(calls.every(c=>['kiambu','kikuyu'].includes(c))).toBeTruthy();
});
