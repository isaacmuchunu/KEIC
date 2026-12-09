import {test,expect,type Page} from '@playwright/test';
import {fixtureSection,fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
import {fixtureCase,fixtureCaseId,fixtureRule} from '../../src/lib/synthetic/risk';
async function openQueue(page:Page,role:'hoi'|'county'){
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;await route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/**/sections/priority?*',async route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;await route.fulfill({json:fixtureSection(root,'priority')})});
 await page.goto('/test/browser/fixture.html?role='+role);
 await page.getByRole('button',{name:'Early warnings',exact:true}).click();
 await page.getByRole('button',{name:'Investigate '+fixtureRule+' at Demonstration school'}).click();
}
test('geographic investigation is read-only and fetches only selected assignment',async({page})=>{
 await page.route('**/api/v1/workspace/**/cases/'+fixtureCaseId+'?*',async route=>{
  const u=new URL(route.request().url());expect(u.pathname).toContain('/workspace/county/cases/');expect(u.searchParams.get('rootId')).toBe('kiambu');
  await route.fulfill({json:fixtureCase(true)});
 });
 await openQueue(page,'county');
 await expect(page.getByRole('heading',{name:'Evaluation evidence'})).toBeVisible();
 await expect(page.getByText('Geographic workspace: read-only investigation.')).toBeVisible();
 await expect(page.getByRole('button',{name:'Submit decision'})).toHaveCount(0);
 await page.getByRole('button',{name:'Back to review queue'}).click();
 await expect(page.getByRole('heading',{name:'Priority review queue'})).toBeVisible();
});
test('institution confirms versioned decision and reloads server state',async({page})=>{
 let version=0,state='OPEN',writes=0;
 await page.route('**/api/v1/workspace/**/cases/'+fixtureCaseId+'?*',async route=>{
  const u=new URL(route.request().url());expect(u.pathname).toContain('/workspace/hoi/cases/');expect(u.searchParams.get('rootId')).toBe('school');await route.fulfill({json:fixtureCase(false,version,state)});
 });
 await page.route('**/api/v1/workspace/**/cases/'+fixtureCaseId+'/actions',async route=>{
  expect(route.request().method()).toBe('POST');const body=route.request().postDataJSON();
  expect(body.expectedVersion).toBe(0);expect(body.rootId).toBe('school');expect(body.action).toBe('acknowledge');expect(body.rationale).toBe('Reviewed synthetic evidence');writes++;version=1;state='ACKNOWLEDGED';
  await route.fulfill({json:{id:fixtureCaseId,state,version,synthetic:true}});
 });
 await openQueue(page,'hoi');
 await page.getByLabel('Action',{exact:true}).selectOption('acknowledge');
 await page.getByLabel('Decision rationale').fill('Reviewed synthetic evidence');
 await expect(page.getByRole('button',{name:'Submit decision'})).toBeDisabled();
 await page.getByRole('checkbox').check();
 await page.getByRole('button',{name:'Submit decision'}).click();
 await expect(page.getByText('Decision recorded. Case version 1.')).toBeVisible();
 await expect(page.getByLabel('Action',{exact:true}).locator('option[value="review"]')).toHaveCount(1);
 expect(writes).toBe(1);
});
test('conflict reloads case without automatically repeating mutation',async({page})=>{
 let writes=0;
 await page.route('**/api/v1/workspace/**/cases/'+fixtureCaseId+'?*',route=>route.fulfill({json:fixtureCase(false,writes?1:0,writes?'ACKNOWLEDGED':'OPEN')}));
 await page.route('**/api/v1/workspace/**/cases/'+fixtureCaseId+'/actions',async route=>{writes++;await route.fulfill({status:409,json:{}})});
 await openQueue(page,'hoi');await page.getByLabel('Action',{exact:true}).selectOption('acknowledge');await page.getByLabel('Decision rationale').fill('Reviewed synthetic evidence');await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Submit decision'}).click();
 await expect(page.getByRole('alert')).toContainText('record changed');
 await expect(page.getByLabel('Action',{exact:true}).locator('option[value="review"]')).toHaveCount(1);
 expect(writes).toBe(1);
});
test('changing publication discards open investigation',async({page})=>{
 await page.route('**/api/v1/workspace/**/cases/'+fixtureCaseId+'?*',route=>route.fulfill({json:fixtureCase(true)}));
 await openQueue(page,'county');await expect(page.getByRole('heading',{name:'Case history'})).toBeVisible();
 await page.getByLabel('Publication',{exact:true}).selectOption('2');await expect(page.getByRole('heading',{name:'Case history'})).toHaveCount(0);
 await expect(page.getByRole('heading',{name:'Priority review queue'})).toBeVisible();
});
