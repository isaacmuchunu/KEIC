import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureSection,fixtureValues} from '../../src/lib/synthetic/workspace';
import {fixtureDataRegister} from '../../src/lib/synthetic/governance';
test('operations centre preserves exact assignment, filters modules and links to governed workflows',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/**/sections/**?*',route=>{
  const url=new URL(route.request().url()),root=url.searchParams.get('rootId')!,section=url.pathname.split('/').at(-1)!;
  expect(url.pathname).toContain('/workspace/hoi/');expect(root).toBe('school');expect(url.searchParams.get('purpose')).toBe('DEMO');
  return route.fulfill({json:fixtureSection(root,section)});
 });
 await page.route('**/api/v1/workspace/hoi/data?*',route=>route.fulfill({json:fixtureDataRegister}));
 await page.goto('/test/browser/fixture.html?role=hoi');
 await page.getByRole('button',{name:'Operations centre',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Institution operations'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Open Administration workspace',exact:true})).toBeVisible();
 await page.getByLabel('Find a module').fill('spreadsheet');
 await expect(page.getByRole('button',{name:'Open Data governance workspace'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Open Reports workspace'})).toHaveCount(0);
 await page.getByRole('button',{name:'Open Data governance workspace'}).click();
 await expect(page.getByRole('heading',{name:'Data batch register'})).toBeVisible();
 await expect(page.getByRole('region',{name:'Data intake summary'})).toBeVisible();
});
test('county operations directory omits institution-only notifications and import without grant',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/**/sections/**?*',route=>{const url=new URL(route.request().url());return route.fulfill({json:fixtureSection(url.searchParams.get('rootId')!,url.pathname.split('/').at(-1)!)})});
 await page.goto('/test/browser/fixture.html?role=county');
 await page.getByRole('button',{name:'Operations centre',exact:true}).click();
 await expect(page.getByRole('heading',{name:'County operations'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Open Notifications workspace'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Open Data governance workspace'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Open Early warnings workspace'})).toBeVisible();
});
