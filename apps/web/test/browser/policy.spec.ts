import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
test('portfolio planning requires exact cohorts, distinct alternatives and valid shared budget',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 let requests=0;
 await page.route('**/api/v1/workspace/policy/policy-simulation',route=>{
  const q=route.request().postDataJSON();requests++;expect(q.rootId).toBe('kiambu');expect(q.domain).toBe('LEARNERS');expect(q.publicationVersion).toBe(1);expect(q.gradeCode).toBe('G2');expect(q.sexCode).toBe('F');expect(q.staffCategory).toBe('ALL');expect(q.facilityCategory).toBe('CLASSROOM');expect(q.budgetKes).toBe(1000);expect(q.alternatives[1].staffBudgetKes).toBe(500);
  const resource={demand:20,resource:10,deficit:10,noActionDeficit:10,deficitReduction:0,largestLocalDeficit:10,institutionsWithDeficit:1,added:0,transferred:0,spentKes:0,feasible:true};
  const c={name:'Central',growthShockBps:0,costShockBps:0,spentKes:0,unspentKes:1000,feasible:true,staffing:resource,facilities:resource,staffRows:[],facilityRows:[]};
  return route.fulfill({json:{rootId:'kiambu',periodId:'p',publicationVersion:1,purpose:'DEMO',synthetic:true,operationalAction:false,policyVersion:'E22-PORTFOLIO-v1',baselineDigest:'a'.repeat(64),resultDigest:'b'.repeat(64),cohorts:{enrolment:{gradeCode:'G2',sexCode:'F'},staffing:{staffCategory:'ALL'},facilities:{category:'CLASSROOM'}},baseline:{enrolment:100,staffingDeficit:10,facilityDeficit:10,enrolmentInstitutions:1,staffingInstitutions:1,facilityInstitutions:1},alternatives:q.alternatives.map((x:any)=>({name:x.name,assumptions:x,trajectory:[{year:0,central:100,low:100,high:100},{year:1,central:105,low:100,high:110}],normal:c,stress:{...c,name:'Joint stress'},sensitivity:[]})),limitations:['Synthetic advisory only.']}});
 });
 await page.goto('/test/browser/fixture.html?role=policy');
 await page.getByRole('button',{name:'Policy simulation',exact:true}).click();
 await expect(page.getByRole('button',{name:'Run policy simulation'})).toBeDisabled();
 await page.getByLabel('Enrolment grade or stage',{exact:true}).selectOption('G2');await page.getByLabel('Enrolment sex cell',{exact:true}).selectOption('F');await page.getByLabel('Staff category code',{exact:true}).fill('ALL');await page.getByLabel('Facility category code',{exact:true}).fill('CLASSROOM');
 await page.getByLabel('Total investment budget (KES)',{exact:true}).fill('1000');await page.getByLabel('Alternative 2 Staffing budget (KES)',{exact:true}).fill('1500');await expect(page.getByRole('button',{name:'Run policy simulation'})).toBeDisabled();
 await page.getByLabel('Alternative 2 Staffing budget (KES)',{exact:true}).fill('500');await page.getByRole('button',{name:'Run policy simulation'}).click();
 await expect(page.getByRole('heading',{name:'Policy comparison'})).toBeVisible();await expect(page.getByRole('heading',{name:'Institutional allocation register'})).toBeVisible();expect(requests).toBe(1);
 await page.getByLabel('Compare alternative',{exact:true}).selectOption('1');await expect(page.getByRole('heading',{name:'Alternative B · sensitivity analysis'})).toBeVisible();
});
test('single-domain assignment cannot open policy portfolio simulation',async({page})=>{
 await page.goto('/test/browser/fixture.html?role=tsc');await expect(page.getByRole('button',{name:'Policy simulation',exact:true})).toHaveCount(0);
});
