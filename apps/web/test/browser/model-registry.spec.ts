import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
test('version registry requires explicit card assumptions and renders assurance evidence',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 const record={id:'version',evaluationId:'evaluation',title:'Synthetic evaluation',measure:'ENROLMENT',familyKey:'a'.repeat(64),release:1,state:'DRAFT',revision:0,cardDigest:'b'.repeat(64),publicationVersion:1,createdAt:'2026-12-09T00:00:00Z'};
 await page.route('**/api/v1/workspace/hoi/model-registry?*',route=>route.fulfill({json:{items:[],candidates:[{id:'evaluation',title:'Synthetic evaluation',measure:'ENROLMENT',publicationVersion:1}],canCreate:true,canMonitor:false,truncated:false,synthetic:true,operationalAction:false}}));
 let calls=0;
 await page.route('**/api/v1/workspace/hoi/model-registry',route=>{const q=route.request().postDataJSON();expect(q.rootId).toBe('school');expect(q.domain).toBe('LEARNERS');expect(q.evaluationId).toBe('evaluation');expect(q.maxWapeBps).toBe(1000);calls++;return route.fulfill({json:{...record,synthetic:true}})});
 await page.route('**/api/v1/workspace/hoi/model-registry/version?*',route=>route.fulfill({json:{...record,card:{method:'DRIFT',intendedUse:'Synthetic planning evidence',limitations:'Retrospective only',explanation:'Endpoint change',prohibitedUse:['Automatic decisions'],score:{method:'DRIFT',holdoutCount:4,mae:0,wapeBps:0,biasBps:0},limits:{maxWapeBps:1000,maxDisparityBps:500,maxRevisionBps:500},fairness:{status:'INSUFFICIENT_EVIDENCE',groups:[],disparityBps:null},reviewEligible:false,evidenceDigest:'c'.repeat(64),lineageDigest:'d'.repeat(64),measurementSupportDigest:'e'.repeat(64)},actions:[],canMonitor:false,checks:[],events:[],synthetic:true,operationalAction:false}}));
 await page.goto('/test/browser/fixture.html?role=hoi');await page.getByRole('button',{name:'Model registry',exact:true}).click();
 await expect(page.getByRole('button',{name:'Register model version'})).toBeDisabled();
 await page.getByLabel('Approved evaluation').selectOption('evaluation');await page.getByLabel('Intended advisory use').fill('Synthetic planning evidence');await page.getByLabel('Known limitations').fill('Retrospective evidence only');await page.getByLabel('Confirm advisory use and explicit assurance limits').check();
 await page.getByRole('button',{name:'Register model version'}).click();await expect(page.getByRole('heading',{name:'Reproducible model card'})).toBeVisible();
 await expect(page.getByText('Group error audit: Insufficient evidence',{exact:false})).toBeVisible();await expect(page.getByRole('heading',{name:'Independent lifecycle decision'})).toHaveCount(0);expect(calls).toBe(1);
});
test('assignment without model permissions has no version registry',async({page})=>{
 await page.goto('/test/browser/fixture.html?role=county');await expect(page.getByRole('button',{name:'Model registry',exact:true})).toHaveCount(0);
});
