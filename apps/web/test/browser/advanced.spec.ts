import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
test('advanced analysis binds exact scope, requires explicit cohort, and renders quality and lineage',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 let calls=0;
 await page.route('**/api/v1/workspace/county/advanced?*',route=>{
  const q=new URL(route.request().url()).searchParams;
  expect(q.get('rootId')).toBe('kiambu');expect(q.get('periodId')).toBe('p');expect(q.get('publicationVersion')).toBe('1');expect(q.get('domain')).toBe('LEARNERS');expect(q.get('purpose')).toBe('DEMO');expect(q.get('profile')).toBe('ENROLMENT_EQUITY');expect(JSON.parse(q.get('dimensions')!)).toEqual({gradeCode:'G1'});calls++;
  return route.fulfill({json:{profile:'ENROLMENT_EQUITY',title:'Enrolment and sex-disaggregated participation',definitionVersion:1,rootId:'kiambu',periodId:'p',periodCode:'DEMO-TERM',publicationVersion:1,previousPeriodId:null,previousPeriodCode:null,synthetic:true,lineageDigest:'a'.repeat(64),filters:{gradeCode:'G1'},quality:{eligibleInstitutions:3,observedInstitutions:3,eligibleCellsPresent:3,missingInstitutions:0,excludedIncompleteInstitutions:0},metrics:[{key:'reported_enrolment',label:'Reported enrolment',metric:'reported_enrolment',metricVersion:1,unit:'learners',status:'AVAILABLE',reason:null,value:'30',numerator:'30',denominator:null,reportingInstitutions:3,availableInstitutions:3,distribution:{min:'5',q1:'7',median:'10',q3:'12',max:'15'}}],sexComposition:{male:'12',female:'18',unknown:'0',femaleShareKnownPercent:'60',femaleToMaleRatio:'1.5'},comparison:null}});
 });
 await page.goto('/test/browser/fixture.html?role=county');
 await page.getByRole('button',{name:'Advanced intelligence',exact:true}).click();
 await expect(page.getByRole('button',{name:'Run advanced analysis'})).toBeDisabled();
 expect(calls).toBe(0);
 await page.getByLabel('Grade / SNE stage',{exact:true}).selectOption('G1');
 await page.getByRole('button',{name:'Run advanced analysis'}).click();
 await expect(page.getByRole('heading',{name:'Institutional distribution'})).toBeVisible();await expect(page.getByRole('region',{name:'Profile reporting quality'})).toBeVisible();await expect(page.getByRole('heading',{name:'Sex-disaggregated enrolment'})).toBeVisible();expect(calls).toBe(1);
 await page.getByLabel('Intelligence profile').selectOption('ATTENDANCE');
 await expect(page.getByRole('heading',{name:'Institutional distribution'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Run advanced analysis'})).toBeDisabled();
});
test('TSC domain exposes only workforce profile',async({page})=>{
 await page.goto('/test/browser/fixture.html?role=tsc');
 await page.getByRole('button',{name:'Advanced intelligence',exact:true}).click();
 await expect(page.getByLabel('Intelligence profile').locator('option')).toHaveCount(1);
 await expect(page.getByLabel('Intelligence profile')).toHaveValue('WORKFORCE');
 await expect(page.getByRole('button',{name:'Run advanced analysis'})).toBeDisabled();
});
