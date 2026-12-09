import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
import {forecastFixture} from '../../src/lib/synthetic/forecast';
test('forecast on explicit request; withhold after changing history, never retain stale projection',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;await route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 let calls=0;await page.route('**/api/v1/workspace/hoi/forecast?*',async route=>{const q=new URL(route.request().url()).searchParams;expect(q.get('rootId')).toBe('school');expect(q.get('periodId')).toBe('p');expect(q.get('measure')).toBe('ENROLMENT');calls++;await route.fulfill({json:q.get('historyYears')==='12'?forecastFixture:{...forecastFixture,status:'INSUFFICIENT_DATA',reason:'INCOMPLETE_OR_INCOMPATIBLE_MATCHED_TERMS',observations:[],projection:null}})});
 await page.goto('/test/browser/fixture.html?role=hoi');await page.getByRole('button',{name:'Forecasting',exact:true}).click();expect(calls).toBe(0);
 await page.getByRole('button',{name:'Evaluate forecast'}).click();await expect(page.getByRole('heading',{name:'Exploratory projection · 2027'})).toBeVisible();await expect(page.getByRole('heading',{name:'Temporal validation'})).toBeVisible();
 await page.getByLabel('Consecutive matched-term years').selectOption('13');await expect(page.getByRole('heading',{name:'Exploratory projection · 2027'})).toHaveCount(0);expect(calls).toBe(1);
 await page.getByRole('button',{name:'Evaluate forecast'}).click();await expect(page.getByRole('heading',{name:'Forecast withheld'})).toBeVisible();await expect(page.getByRole('heading',{name:'Temporal validation'})).toHaveCount(0);
});
