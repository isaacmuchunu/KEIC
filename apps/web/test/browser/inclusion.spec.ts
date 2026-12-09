import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
test('SNE stage selection binds exact cohort and withholds sensitive measures without school rows',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 let calls=0;
 await page.route('**/api/v1/workspace/county/inclusion?*',route=>{
  const q=new URL(route.request().url()).searchParams;expect(q.get('rootId')).toBe('kiambu');expect(q.get('periodId')).toBe('p');expect(q.get('publicationVersion')).toBe('1');expect(q.get('domain')).toBe('LEARNERS');expect(q.get('purpose')).toBe('DEMO');expect(q.get('kind')).toBe('INCLUSION');
  const filters=JSON.parse(q.get('dimensions')!);expect(filters).toEqual({level:'SNE',gradeCode:'SNE_FOUNDATION',provisionMode:'STAGE_BASED'});calls++;
  return route.fulfill({json:{rootId:'kiambu',periodId:'p',periodCode:'DEMO-TERM',publicationVersion:1,domain:'LEARNERS',kind:'INCLUSION',synthetic:true,filters,quality:{expected:2,reporting:1,missing:1,status:'SUPPRESSED'},counts:{enrolled:null,supportRequired:null,supportPlanned:null,supportReceived:null},localGap:null,coveragePercent:null,rows:[],page:0,totalRows:0,plan:null,lineageDigest:'a'.repeat(64)}});
 });
 await page.goto('/test/browser/fixture.html?role=county');
 await page.getByRole('button',{name:'Inclusive education',exact:true}).click();
 await expect(page.getByRole('button',{name:'Run inclusion analysis'})).toBeDisabled();
 await page.getByLabel('Grade or SNE stage',{exact:true}).selectOption('SNE_FOUNDATION');
 await page.getByRole('button',{name:'Run inclusion analysis'}).click();
 await expect(page.getByText('Learner measures withheld together',{exact:false})).toBeVisible();expect(calls).toBe(1);
 await expect(page.getByRole('heading',{name:'Institutional resource register'})).toHaveCount(0);
 await page.getByLabel('Education level',{exact:true}).selectOption('SENIOR');
 await expect(page.getByLabel('Grade or SNE stage').locator('option')).toHaveCount(4);
 await expect(page.getByRole('button',{name:'Run inclusion analysis'})).toBeDisabled();
});
test('workforce-only assignment sees specialist staffing rather than learner cohorts',async({page})=>{
 await page.goto('/test/browser/fixture.html?role=tsc');await page.getByRole('button',{name:'Inclusive education',exact:true}).click();
 await expect(page.getByLabel('Resource category',{exact:true})).toBeVisible();
 await expect(page.getByLabel('Grade or SNE stage',{exact:true})).toHaveCount(0);
 await expect(page.getByLabel('Available resource units',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Run inclusion analysis'})).toBeDisabled();
});
