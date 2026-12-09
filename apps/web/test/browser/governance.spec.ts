import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
import {fixtureDataRegister,fixtureCsv,fixtureBatch,flatEnrolmentCsv} from '../../src/lib/synthetic/governance';
test('data intake uses exact workspace, source and period without a publication parameter',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;await route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/hoi/data?*',async route=>{const q=new URL(route.request().url()).searchParams;expect(q.get('rootId')).toBe('school');expect(q.get('periodId')).toBe('p');expect(q.has('publicationVersion')).toBe(false);await route.fulfill({json:fixtureDataRegister})});
 let created=false;
 await page.route('**/api/v1/workspace/hoi/data',async route=>{const body=route.request().postDataJSON();expect(body.rootId).toBe('school');expect(body.periodId).toBe('p');expect(body.sourceId).toBe('demo-source');expect(body.contractId).toBe('demo-contract');expect(body.csv).toBe(fixtureCsv);expect(body.publicationVersion).toBeUndefined();created=true;await route.fulfill({json:{id:fixtureBatch.id,state:'RECEIVED'}})});
 await page.route('**/api/v1/workspace/hoi/data/demo-batch?*',async route=>{await route.fulfill({json:fixtureBatch})});
 await page.goto('/test/browser/fixture.html?role=hoi');
 await page.getByRole('button',{name:'Data governance',exact:true}).click();
 await page.getByRole('button',{name:'Receive CSV batch',exact:true}).click();
 await page.getByLabel('Import source').selectOption('demo-source');
 await page.getByLabel('Source contract').selectOption('demo-contract');
 await page.getByLabel('CSV content').fill(fixtureCsv);
 await expect(page.getByRole('button',{name:'Receive batch',exact:true})).toBeDisabled();
 await page.getByLabel('I confirm this is synthetic aggregate data, not personal or operational records.').check();
 await page.getByRole('button',{name:'Receive batch',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Validation issues'})).toBeVisible();
 expect(created).toBeTruthy();
 await expect(page.getByText('No issues recorded.',{exact:false})).toBeVisible();
});

test('flat spreadsheet upload binds selected source and reporting scope',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;await route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/hoi/data?*',route=>route.fulfill({json:fixtureDataRegister}));
 await page.route('**/api/v1/workspace/hoi/data/demo-batch?*',route=>route.fulfill({json:fixtureBatch}));
 let received=false;await page.route('**/api/v1/workspace/hoi/data/file',async route=>{const d=route.request().postDataJSON();expect(d.rootId).toBe('school');expect(d.periodId).toBe('p');expect(d.template).toBe('ENROLMENT');expect(d.fileFormat).toBe('CSV');expect(Buffer.from(d.contentBase64,'base64').toString()).toBe(flatEnrolmentCsv);received=true;await route.fulfill({json:{id:fixtureBatch.id,state:'RECEIVED'}})});
 await page.goto('/test/browser/fixture.html?role=hoi');await page.getByRole('button',{name:'Data governance',exact:true}).click();await page.getByRole('button',{name:'Upload Excel or CSV'}).click();
 await page.getByLabel('Data source',{exact:true}).selectOption('demo-source');await page.getByLabel('Approved contract').selectOption('demo-contract');await page.getByLabel('Data template').selectOption('ENROLMENT');
 await page.getByLabel('Choose CSV or Excel file').setInputFiles({name:'return.csv',mimeType:'text/csv',buffer:Buffer.from(flatEnrolmentCsv)});
 await expect(page.getByRole('button',{name:'Receive spreadsheet'})).toBeDisabled();await page.getByLabel('Confirm synthetic aggregate spreadsheet and selected source contract.',{exact:false}).check();await page.getByRole('button',{name:'Receive spreadsheet'}).click();
 await expect(page.getByRole('heading',{name:'Validation issues'})).toBeVisible();expect(received).toBeTruthy();
});
