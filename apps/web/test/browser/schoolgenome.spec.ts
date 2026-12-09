import {test,expect} from '@playwright/test';
import {fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
test('SchoolGenome directory and twin preserve scope, historical gaps and evidence',async({page})=>{
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 let details=0;
 await page.route('**/api/v1/workspace/county/genome?*',route=>{
  const q=new URL(route.request().url()).searchParams;expect(q.get('rootId')).toBe('kiambu');expect(q.get('periodId')).toBe('p');expect(q.get('publicationVersion')).toBe('1');expect(q.get('purpose')).toBe('DEMO');expect(q.get('domain')).toBe('LEARNERS');
  const school={id:'school',name:'Demonstration school',code:'DEMO-SCHOOL'},base={rootId:'kiambu',periodId:'p',publicationVersion:1,synthetic:true};
  if(!q.has('schoolId'))return route.fulfill({json:{...base,schools:[school],total:1,page:0}});
  expect(q.get('schoolId')).toBe('school');details++;
  const periods=[{id:'p',code:'DEMO-TERM',year:2026,term:1,startsAt:'2026-01-01',endsAt:'2026-04-01',levels:['PRIMARY','JUNIOR']}];
  return route.fulfill({json:{...base,school,publicationCreatedAt:'2026-02-01',domains:['LEARNERS'],periods,coverage:[{periodId:'p',domains:[{domain:'LEARNERS',factCount:1,latestObservation:'2026-02-01'}]}],series:[{id:'metric',domain:'LEARNERS',profile:'ATTENDANCE',label:'Attendance rate',dimensions:{gradeCode:'G1'},unit:'percent',points:[{periodId:'p',value:null,status:'UNAVAILABLE',reason:'NO_VALID_MEASUREMENTS',digest:null}],matchedTermChange:null}],lineageDigest:'a'.repeat(64),operational:{asOf:'2026-12-09',periodId:'p',domains:[{domain:'LEARNERS',risks:null,interventions:null}]}}});
 });
 await page.goto('/test/browser/fixture.html?role=county');await page.getByRole('button',{name:'SchoolGenome',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Authorised institution directory'})).toBeVisible();
 await page.getByRole('button',{name:'Open SchoolGenome for Demonstration school'}).click();
 await expect(page.getByRole('heading',{name:'Longitudinal institutional profile'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Current risks and intervention outcomes'})).toBeVisible();
 await expect(page.getByText('Not comparable or unavailable',{exact:false})).toBeVisible();expect(details).toBe(1);
 await page.getByLabel('History window').selectOption('1');await expect.poll(()=>details).toBe(2);
 await page.getByRole('button',{name:'Choose another institution'}).click();await expect(page.getByRole('heading',{name:'Authorised institution directory'})).toBeVisible();
});
