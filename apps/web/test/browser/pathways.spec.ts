import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
test('CBE catalogue and analysis stay bound to selected assignment, period, publication and combination',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 const combo={code:'DEMO-STEM-01',pathwayCode:'STEM',pathwayName:'STEM',track:'DEMO-SCIENCES',subjects:['Mathematics','Physics','Chemistry'].map(name=>({code:name,name})),sourceRef:'Synthetic only'};
 let analysed=0;
 await page.route('**/api/v1/workspace/county/pathways?*',route=>{
  const q=new URL(route.request().url()).searchParams;
  expect(q.get('rootId')).toBe('kiambu');expect(q.get('periodId')).toBe('p');expect(q.get('publicationVersion')).toBe('1');expect(q.get('domain')).toBe('LEARNERS');expect(q.get('purpose')).toBe('DEMO');
  const selected=q.get('combinationCode');if(selected){expect(selected).toBe(combo.code);analysed++;}
  const m=(value:number|null)=>({value,reporting:value===null?0:1,expected:1,status:value===null?'UNAVAILABLE':'AVAILABLE'});
  return route.fulfill({json:{rootId:'kiambu',periodId:'p',periodCode:'DEMO-TERM',demandPeriodId:'p',demandPeriodCode:'DEMO-TERM',publicationVersion:1,gradeCode:q.get('gradeCode'),curriculumCode:'DEMO-CBE',synthetic:true,catalogue:[combo],combination:selected?combo:null,analysis:selected?{demand:{firstChoice:m(30),confirmed:m(20),unresolved:m(5),confirmedPercent:66.7,unresolvedPercent:16.7},offer:{capacity:m(25),enrolled:m(20),utilisationPercent:80,localVacancies:m(5),localOverCapacity:m(0),offeringInstitutions:1},resources:{teachers:null,rooms:null},comparison:{status:'NOT_ALIGNED',grossDemandMinusCapacity:null},rows:[],page:0,totalRows:0,lineageDigest:'a'.repeat(64)}:null}});
 });
 await page.goto('/test/browser/fixture.html?role=county');
 await page.getByRole('button',{name:'CBE pathways',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Curriculum subject-combination catalogue'})).toBeVisible();
 await page.getByLabel('Subject combination',{exact:true}).selectOption(combo.code);
 await expect(page.getByRole('heading',{name:'DEMO-STEM-01 · Grade 9 demand'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'G10 institutional provision'})).toBeVisible();
 await expect(page.getByText('Resource figures require workforce and infrastructure permission',{exact:false})).toBeVisible();
 expect(analysed).toBe(1);
 await page.getByLabel('Senior grade',{exact:true}).selectOption('G11');
 await expect(page.getByRole('heading',{name:'G11 institutional provision'})).toBeVisible();
});
test('workforce-only TSC assignment has no CBE pathways navigation',async({page})=>{
 await page.goto('/test/browser/fixture.html?role=tsc');
 await expect(page.getByRole('button',{name:'CBE pathways',exact:true})).toHaveCount(0);
});
