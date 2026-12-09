import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
import {forecastFixture} from '../../src/lib/synthetic/forecast';
import {modelRegister,modelDetail,modelRecord,monitorRegister,monitorResult} from '../../src/lib/synthetic/models';
test('capture forecast evidence then review exact evaluation and withhold stale evidence',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;await route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/hoi/forecast?*',route=>route.fulfill({json:forecastFixture}));
 let saved=false,submitted=false,stale=false;
 await page.route('**/api/v1/workspace/hoi/models',async route=>{const b=route.request().postDataJSON();expect(b.evidenceDigest).toBe(forecastFixture.evidenceDigest);expect(b.historyYears).toBe(12);expect(b.rootId).toBe('school');saved=true;await route.fulfill({json:{id:modelRecord.id,state:'DRAFT',version:0,synthetic:true}})});
 await page.route('**/api/v1/workspace/hoi/models?*',route=>route.fulfill({json:modelRegister}));
 await page.route('**/api/v1/workspace/hoi/models/demo-model?*',route=>route.fulfill({json:stale?{...modelDetail,state:'SUBMITTED',version:1,status:'REVALIDATION_REQUIRED',evidence:null,actions:[]}:submitted?{...modelDetail,state:'SUBMITTED',version:1,actions:[]}:modelDetail}));
 await page.route('**/api/v1/workspace/hoi/models/demo-model/actions',async route=>{const b=route.request().postDataJSON();expect(b.action).toBe('submit');expect(b.expectedVersion).toBe(0);submitted=true;await route.fulfill({json:{id:modelRecord.id,state:'SUBMITTED',version:1,synthetic:true}})});
 await page.goto('/test/browser/fixture.html?role=hoi');await page.getByRole('button',{name:'Forecasting',exact:true}).click();await page.getByRole('button',{name:'Evaluate forecast'}).click();
 await page.getByLabel('Evaluation title').fill(modelRecord.title);await page.getByLabel('Confirm immutable evaluation evidence, not model deployment approval').check();await page.getByRole('button',{name:'Register evaluation',exact:true}).click();await expect(page.getByRole('status')).toContainText('Evaluation registered');expect(saved).toBeTruthy();
 await page.getByRole('button',{name:'Model governance',exact:true}).click();await page.getByRole('button',{name:'Open '+modelRecord.title}).click();
 await page.getByLabel('Evaluation decision').selectOption('submit');await page.getByLabel('Decision rationale').fill('Submit model evaluation for review');await page.getByLabel('I confirm this action for the current record version.').check();await page.getByRole('button',{name:'Record model decision'}).click();await expect(page.getByText(/Submitted · Version 1/)).toBeVisible();expect(submitted).toBeTruthy();
 stale=true;await page.getByRole('button',{name:'Revalidate evidence'}).click();await expect(page.getByText('Current evidence cannot be revalidated.',{exact:false})).toBeVisible();await expect(page.getByRole('heading',{name:'Temporal validation'})).toHaveCount(0);
});

test('portfolio monitoring requires selection and confirmation, records stale evidence without changing approval',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;await route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/hoi/models?*',route=>route.fulfill({json:monitorRegister}));
 let calls=0;
 await page.route('**/api/v1/workspace/hoi/models/monitor',async route=>{const p=route.request().postDataJSON();expect(p.rootId).toBe('school');expect(p.evaluationIds).toEqual([modelRecord.id]);expect(p.publicationVersion).toBeUndefined();calls++;await route.fulfill({json:monitorResult})});
 await page.goto('/test/browser/fixture.html?role=hoi');await page.getByRole('button',{name:'Model governance',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Portfolio evidence monitoring'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Run evidence checks'})).toBeDisabled();
 await page.getByRole('checkbox',{name:/Synthetic enrolment evaluation/}).check();
 await expect(page.getByRole('button',{name:'Run evidence checks'})).toBeDisabled();
 await page.getByLabel('Record these evidence-monitoring checks in the audit history').check();await page.getByRole('button',{name:'Run evidence checks'}).click();
 await expect(page.getByText('1 monitoring checks recorded.')).toBeVisible();await expect(page.getByText('Publication superseded',{exact:true})).toBeVisible();expect(calls).toBe(1);
 await test.info().attach('desktop-model-monitoring',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
 await expect(page.getByRole('row').filter({hasText:modelRecord.title}).first()).toContainText('Approved');
});
