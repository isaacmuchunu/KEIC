import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
import {scenarioRegister,scenarioBaseline,scenarioDetail,scenarioRecord} from '../../src/lib/synthetic/scenarios';
test('school scenario compares distinct alternatives and requires explicit submission',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;await route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/hoi/scenarios?*',route=>route.fulfill({json:scenarioRegister}));
 await page.route('**/api/v1/workspace/hoi/scenarios/baseline?*',async route=>{const q=new URL(route.request().url()).searchParams;expect(q.get('rootId')).toBe('school');expect(q.get('mode')).toBe('ENROLMENT');await route.fulfill({json:scenarioBaseline})});
 let created=false,submitted=false;
 await page.route('**/api/v1/workspace/hoi/scenarios',async route=>{const b=route.request().postDataJSON();expect(b.baselineDigest).toBe(scenarioBaseline.baselineDigest);expect(b.assumptions.alternatives[1].growthBps).toBe(500);created=true;await route.fulfill({json:{id:scenarioRecord.id,state:'DRAFT',version:0,synthetic:true}})});
 await page.route('**/api/v1/workspace/hoi/scenarios/demo-scenario?*',route=>route.fulfill({json:submitted?{...scenarioDetail,state:'SUBMITTED',version:1,actions:[]}:scenarioDetail}));
 await page.route('**/api/v1/workspace/hoi/scenarios/demo-scenario/actions',async route=>{const b=route.request().postDataJSON();expect(b.action).toBe('submit');expect(b.expectedVersion).toBe(0);submitted=true;await route.fulfill({json:{id:scenarioRecord.id,state:'SUBMITTED',version:1,synthetic:true}})});
 await page.goto('/test/browser/fixture.html?role=hoi');await page.getByRole('button',{name:'Scenario planning',exact:true}).click();
 await page.getByRole('button',{name:'Create comparison'}).click();await page.getByLabel('Scenario title').fill(scenarioRecord.title);
 await expect(page.getByRole('button',{name:'Evaluate and save comparison'})).toBeDisabled();
 await page.getByLabel('I confirm these synthetic assumptions and request an immutable, advisory comparison.').check();await page.getByRole('button',{name:'Evaluate and save comparison'}).click();await expect(page.getByRole('alert')).toContainText('substantively different');expect(created).toBeFalsy();
 await page.getByLabel('Assumed demand change (%)').nth(1).fill('5');await page.getByLabel('I confirm these synthetic assumptions and request an immutable, advisory comparison.').check();await page.getByRole('button',{name:'Evaluate and save comparison'}).click();
 await expect(page.getByRole('heading',{name:'Alternative comparison'})).toBeVisible();expect(created).toBeTruthy();
 await page.getByLabel('Scenario decision').selectOption('submit');await page.getByLabel('Decision rationale').fill('Submit scenario comparison for review');await page.getByLabel('I confirm this action for the current record version.').check();await page.getByRole('button',{name:'Record scenario decision'}).click();await expect(page.getByText(/Submitted · Version 1/)).toBeVisible();expect(submitted).toBeTruthy();
});
