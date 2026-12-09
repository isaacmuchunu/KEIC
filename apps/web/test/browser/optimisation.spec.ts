import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
import {staffBaseline,optimisationFixture} from '../../src/lib/synthetic/optimisation';
import {scenarioRegister} from '../../src/lib/synthetic/scenarios';
test('allocation uses scoped workforce baseline and clears result when assumptions change',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;await route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/tsc/scenarios?*',route=>route.fulfill({json:scenarioRegister}));
 await page.route('**/api/v1/workspace/tsc/scenarios/baseline?*',route=>route.fulfill({json:staffBaseline}));
 let calls=0;await page.route('**/api/v1/workspace/tsc/scenarios/optimise',async route=>{const b=route.request().postDataJSON();expect(b.rootId).toBe('kiambu');expect(b.domain).toBe('WORKFORCE');expect(b.baselineDigest).toBe(staffBaseline.baselineDigest);expect(b.budgetKes).toBe(500);expect(b.maxTransferredUnits).toBe(5);calls++;await route.fulfill({json:optimisationFixture})});
 await page.goto('/test/browser/fixture.html?role=tsc');await page.getByRole('button',{name:'Scenario planning',exact:true}).click();await page.getByLabel('Staff category *').fill('ALL');await page.getByLabel('Measure unit *').selectOption('HEADCOUNT');await page.getByRole('button',{name:'Optimise allocation',exact:true}).click();
 await page.getByLabel('Budget ceiling (KES)').fill('500');await page.getByLabel('Maximum transferred teachers').fill('5');await page.getByLabel('Cost per transfer (KES)').fill('100');await page.getByRole('button',{name:'Generate allocation proposal'}).click();
 await expect(page.getByText('Remaining stress shortage',{exact:true})).toBeVisible();expect(calls).toBe(1);await expect(page.getByRole('button',{name:'Save generated comparison'})).toBeDisabled();
 await test.info().attach('desktop-allocation-proposal',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
 await page.getByLabel('Budget ceiling (KES)').fill('400');await expect(page.getByRole('button',{name:'Save generated comparison'})).toHaveCount(0);
});
