import {test,expect,type Page} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
import {reportingRegister,reportDraft,reportPublished,reportRecord,reportCsv} from '../../src/lib/synthetic/reporting';
async function openReporting(page:Page,register=reportingRegister){
 await page.route('**/api/v1/workspace/**/report?*',async route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;await route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/hoi/reports?*',async route=>{const q=new URL(route.request().url()).searchParams;expect(q.get('rootId')).toBe('school');expect(q.has('publicationVersion')).toBe(false);await route.fulfill({json:register})});
 await page.goto('/test/browser/fixture.html?role=hoi');
 await page.getByRole('button',{name:'Reports',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Versioned report register'})).toBeVisible();
}
test('report draft requires confirmation, frozen publication and versioned submission',async({page})=>{
 let submitted=false,created=false;
 await page.route('**/api/v1/workspace/hoi/reports',async route=>{const d=route.request().postDataJSON();expect(d.rootId).toBe('school');expect(d.periodId).toBe('p');expect(d.publicationVersion).toBe(1);expect(d.metric).toBe('reported_enrolment');expect(d.template).toBe('INDICATOR_BRIEF');created=true;await route.fulfill({json:{id:reportRecord.id,state:'DRAFT',version:0,synthetic:true}})});
 await page.route('**/api/v1/workspace/hoi/reports/demo-report?*',async route=>route.fulfill({json:submitted?{...reportDraft,state:'SUBMITTED',version:1,actions:[]}:reportDraft}));
 await page.route('**/api/v1/workspace/hoi/reports/demo-report/actions',async route=>{const d=route.request().postDataJSON();expect(d.expectedVersion).toBe(0);expect(d.action).toBe('submit');submitted=true;await route.fulfill({json:{id:reportRecord.id,state:'SUBMITTED',version:1,synthetic:true}})});
 await openReporting(page);await page.getByRole('button',{name:'Create report',exact:true}).click();
 await page.getByLabel('Report title').fill(reportRecord.title);
 await expect(page.getByRole('button',{name:'Save report draft'})).toBeDisabled();
 await page.getByLabel('Confirm creation of an immutable synthetic report version for independent review.').check();
 await page.getByRole('button',{name:'Save report draft'}).click();expect(created).toBeTruthy();
 await expect(page.getByRole('heading',{name:'Report preview'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Download PDF'})).toHaveCount(0);
 await page.getByLabel('Report decision').selectOption('submit');
 await page.getByLabel('Decision rationale').fill('Submit synthetic report for review');
 await page.getByLabel('I confirm this action for the current record version.').check();
 await page.getByRole('button',{name:'Record report decision'}).click();await expect(page.getByText(/Workflow version 1/)).toBeVisible();expect(submitted).toBeTruthy();
});
test('published report download verifies SHA-256 before saving',async({page})=>{
 const b=Buffer.from(reportCsv),sha256=createHash('sha256').update(b).digest('hex');let valid=false;
 await page.route('**/api/v1/workspace/hoi/reports/demo-report?*',route=>route.fulfill({json:reportPublished}));
 await page.route('**/api/v1/workspace/hoi/reports/demo-report/download?*',async route=>{const q=new URL(route.request().url()).searchParams;expect(q.get('format')).toBe('CSV');expect(q.get('rootId')).toBe('school');await route.fulfill({json:{filename:'KEIC-SYNTHETIC-reported_enrolment-r1.csv',format:'CSV',base64:b.toString('base64'),sha256:valid?sha256:'c'.repeat(64),synthetic:true}})});
 await openReporting(page,{...reportingRegister,items:[reportPublished]});await page.getByRole('button',{name:'Open '+reportRecord.title}).click();
 await page.getByRole('button',{name:'Download CSV'}).click();await expect(page.getByRole('alert')).toContainText('Download could not be verified');
 valid=true;const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Download CSV'}).click();const download=await pending;expect(download.suggestedFilename()).toBe('KEIC-SYNTHETIC-reported_enrolment-r1.csv');expect(await readFile((await download.path())!,'utf8')).toBe(reportCsv);
});
