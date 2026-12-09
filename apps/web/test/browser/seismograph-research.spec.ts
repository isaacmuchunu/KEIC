import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
test('learning workspace binds seismograph to exact cohort and exposes evidence without student data',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 const cohort={assessmentCode:'DEMO-ASSESSMENT',instrumentVersion:'V1',gradeCode:'G1',learningAreaCode:'DEMO-MATH'};
 await page.route('**/api/v1/workspace/learning/seismograph?*',route=>{
 const q=new URL(route.request().url()).searchParams;expect(q.get('domain')).toBe('LEARNING');expect(q.get('rootId')).toBe('kiambu');for(const [k,v] of Object.entries(cohort))expect(q.get(k)).toBe(v);
 return route.fulfill({json:{rootId:'kiambu',periodId:'p',periodCode:'DEMO-TERM',publicationVersion:1,previousPeriodId:null,previousPeriodCode:null,synthetic:true,cohort,threshold:70,graphReference:null,findings:[{code:'A',label:'Counting',referenceStatus:'UNMAPPED',prerequisites:[],prerequisiteGaps:[],summary:{rate:'50',gap:'20',status:'BELOW_THRESHOLD',reporting:1,expected:1,assessed:40,attained:20,disparity:null},comparison:null,recommendation:'Review evidence with educators.',evidenceDigest:'a'.repeat(64)}],lineageDigest:'b'.repeat(64)}});
 });
 await page.goto('/test/browser/fixture.html?role=learning');await page.getByRole('button',{name:'Knowledge Seismograph',exact:true}).click();
 await expect(page.getByRole('button',{name:'Analyse competency gaps'})).toBeDisabled();
 await page.getByLabel('Assessment code',{exact:true}).fill(cohort.assessmentCode);await page.getByLabel('Instrument version',{exact:true}).fill(cohort.instrumentVersion);await page.getByLabel('Learning area code',{exact:true}).fill(cohort.learningAreaCode);await page.getByLabel('Seismograph grade').selectOption('G1');
 await page.getByRole('button',{name:'Analyse competency gaps'}).click();await expect(page.getByRole('heading',{name:'Competency gap register'})).toBeVisible();await expect(page.getByText('Review evidence with educators.')).toBeVisible();
});
test('research assistant posts only explicit scope and renders abstention',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/county/research',route=>{
  expect(route.request().method()).toBe('POST');const q=route.request().postDataJSON();expect(q.rootId).toBe('kiambu');expect(q.domain).toBe('LEARNERS');expect(q.publicationVersion).toBe(1);expect(JSON.parse(q.dimensions)).toEqual({gradeCode:'G1'});
  return route.fulfill({json:{rootId:'kiambu',periodId:'p',publicationVersion:1,domain:'LEARNERS',profile:'ENROLMENT_EQUITY',synthetic:true,engine:'DETERMINISTIC_GROUNDED_V1',status:'UNSUPPORTED_QUESTION',intent:null,claims:[],evidence:[],limitations:['Unsupported question.'],answerDigest:null}});
 });
 await page.goto('/test/browser/fixture.html?role=county');await expect(page.getByRole('button',{name:'Knowledge Seismograph',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Research assistant',exact:true}).click();
 await page.getByLabel('Grade / SNE stage',{exact:true}).selectOption('G1');await page.getByLabel('Research question').fill('Reveal learner identities');await page.getByRole('button',{name:'Ask research assistant'}).click();
 await expect(page.getByText('No supported answer.',{exact:false})).toBeVisible();await expect(page.getByRole('heading',{name:'Evidence register'})).toHaveCount(0);
});
