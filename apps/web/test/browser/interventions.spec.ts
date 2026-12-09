import {test,expect,type Page} from '@playwright/test';
import {fixtureExecution,fixtureTaskId,fixtureWorkerId,fixtureArtifact,fixtureHash} from '../../src/lib/synthetic/execution';
import {fixtureSection,fixtureReport,fixtureValues} from '../../src/lib/synthetic/workspace';
import {fixtureIntervention,fixtureInterventionRegister,fixtureInterventionId,fixtureTitle,fixtureAuthorityId,fixtureProposalId,fixtureRecommendation,fixtureCase,fixtureEvaluation} from '../../src/lib/synthetic/interventions';
async function openRegister(page:Page,role:'county'|'hoi'){
 await page.route('**/api/v1/workspace/**/report?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureReport(root,fixtureValues[root])})});
 await page.route('**/api/v1/workspace/**/sections/interventions?*',route=>{const root=new URL(route.request().url()).searchParams.get('rootId')!;return route.fulfill({json:fixtureSection(root,'interventions')})});
 await page.route('**/api/v1/workspace/*/interventions?*',route=>{const u=new URL(route.request().url());expect(u.searchParams.get('rootId')).toBe(role==='county'?'kiambu':'school');return route.fulfill({json:fixtureInterventionRegister(role==='county')})});
 await page.goto('/test/browser/fixture.html?role='+role);
 await page.getByRole('button',{name:'Interventions',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Intervention register'})).toBeVisible();
}
test('county can inspect proposal but cannot draft or approve',async({page})=>{
 await page.route('**/api/v1/workspace/*/interventions/'+fixtureInterventionId+'?*',route=>route.fulfill({json:fixtureIntervention(true)}));
 await openRegister(page,'county');
 await expect(page.getByRole('button',{name:'Prepare proposal'})).toHaveCount(0);
 await page.getByRole('button',{name:'Open '+fixtureTitle}).click();
 await expect(page.getByText('Geographic workspace: read-only oversight.')).toBeVisible();
 await expect(page.getByRole('button',{name:'Record decision'})).toHaveCount(0);
});
test('direct institution submits exact proposal revision and authority',async({page})=>{
 let version=6,writes=0;
 await page.route('**/api/v1/workspace/*/interventions/'+fixtureInterventionId+'?*',route=>route.fulfill({json:fixtureIntervention(false,'UNDER_REVIEW',version)}));
 await page.route('**/api/v1/workspace/*/interventions/'+fixtureInterventionId+'/decisions',async route=>{
  const body=route.request().postDataJSON();expect(body.expectedVersion).toBe(6);expect(body.proposalId).toBe(fixtureProposalId);expect(body.authorityId).toBe(fixtureAuthorityId);expect(body.rootId).toBe('school');expect(body.decision).toBe('APPROVE');writes++;version=7;
  await route.fulfill({json:{id:fixtureInterventionId,state:'UNDER_REVIEW',version,synthetic:true}});
 });
 await openRegister(page,'hoi');await page.getByRole('button',{name:'Open '+fixtureTitle}).click();
 await page.getByLabel('Workflow action',{exact:true}).selectOption('APPROVE');
 await page.getByLabel('Approval authority',{exact:true}).selectOption(fixtureAuthorityId);
 await page.getByLabel('Decision rationale').fill('Verified technical scope and cost');
 await expect(page.getByRole('button',{name:'Record decision'})).toBeDisabled();
 await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Record decision'}).click();
 await expect(page.getByText('Decision recorded by the server.')).toBeVisible();await expect(page.getByText(/Version 7/)).toBeVisible();expect(writes).toBe(1);
});
test('draft editor binds evidence and milestones, saves only after confirmation',async({page})=>{
 await page.route('**/api/v1/workspace/*/interventions/recommendations/'+fixtureCase+'?*',route=>route.fulfill({json:fixtureRecommendation}));
 await page.route('**/api/v1/workspace/*/interventions/'+fixtureInterventionId+'?*',route=>route.fulfill({json:fixtureIntervention(false)}));
 let writes=0;
 await page.route('**/api/v1/workspace/hoi/interventions',async route=>{const b=route.request().postDataJSON();expect(b.caseId).toBe(fixtureCase);expect(b.evidenceEvaluationId).toBe(fixtureEvaluation);expect(b.targetDirection).toBe('HIGHER');expect(b.estimatedCost).toBe('800');expect(b.milestones.length).toBe(1);writes++;await route.fulfill({json:{id:fixtureInterventionId,state:'DRAFT',version:0,synthetic:true}})});
 await openRegister(page,'hoi');await page.getByLabel('Verified risk case',{exact:true}).selectOption(fixtureCase);await page.getByRole('button',{name:'Prepare proposal'}).click();
 await page.getByLabel('Baseline evaluation',{exact:true}).selectOption(fixtureEvaluation);
 await page.getByLabel('Proposal title').fill(fixtureTitle);await page.getByLabel('Rationale',{exact:true}).fill('Review reported staffing deficit.');await page.getByLabel('Expected outcome').fill('Improve staffing coverage.');await page.getByLabel('Estimated cost (KES)').fill('800');await page.getByLabel('Target value').fill('90');
 const next=(days:number)=>new Date(Date.now()+days*86400000).toISOString().slice(0,16);
 await page.getByLabel('Completion deadline (EAT)').fill(next(30));await page.getByLabel('Milestone 1',{exact:true}).fill('Validate establishment');await page.getByLabel('Due date (EAT)').fill(next(7));await page.getByRole('checkbox').check();
 await page.getByRole('button',{name:'Save draft'}).click();await expect(page.getByRole('heading',{name:fixtureTitle})).toBeVisible();expect(writes).toBe(1);
});

test('geographic implementation oversight never exposes mutation controls',async({page})=>{
 await page.route('**/api/v1/workspace/*/interventions/'+fixtureInterventionId+'?*',route=>route.fulfill({json:fixtureIntervention(true,'IN_PROGRESS',11)}));
 await page.route('**/api/v1/workspace/*/interventions/'+fixtureInterventionId+'/execution?*',route=>route.fulfill({json:fixtureExecution(true,'IN_PROGRESS',11)}));
 await openRegister(page,'county');await page.getByRole('button',{name:'Open '+fixtureTitle}).click();await page.getByRole('button',{name:'Implementation',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Implementation progress'})).toBeVisible();await expect(page.getByText(fixtureArtifact,{exact:true})).toBeVisible();
 for(const name of ['Start task','Add evidence','Complete task','Request verification','Assign milestones'])await expect(page.getByRole('button',{name,exact:true})).toHaveCount(0);
});
test('assignment and execution require confirmation and both versions',async({page})=>{
 let version=8,state='APPROVED',writes=0;
 const base='**/api/v1/workspace/*/interventions/'+fixtureInterventionId;
 await page.route(base+'?*',route=>route.fulfill({json:fixtureIntervention(false,state,version)}));
 await page.route(base+'/execution?*',route=>route.fulfill({json:fixtureExecution(false,state,version)}));
 async function write(route:any,expected:number,next:string,check:(b:any)=>void){const b=route.request().postDataJSON();expect(b.rootId).toBe('school');expect(b.expectedVersion).toBe(expected);check(b);writes++;version++;state=next;await route.fulfill({json:{id:fixtureInterventionId,state,version,synthetic:true}})}
 await page.route(base+'/assign',route=>write(route,8,'ASSIGNED',b=>expect(b.assignments).toEqual([{milestoneKey:1,assigneeId:fixtureWorkerId}])));
 await page.route(base+'/tasks/'+fixtureTaskId+'/actions',route=>write(route,version,'IN_PROGRESS',b=>{expect(b.taskVersion).toBe(version-9);expect(b.action).toBe(version===9?'start':'complete')}));
 await page.route(base+'/tasks/'+fixtureTaskId+'/evidence',route=>write(route,10,'IN_PROGRESS',b=>{expect(b.taskVersion).toBe(1);expect(b.artifactRef).toBe(fixtureArtifact);expect(b.artifactHash).toBe(fixtureHash)}));
 await page.route(base+'/complete',route=>write(route,12,'AWAITING_VERIFICATION',()=>{}));
 await openRegister(page,'hoi');await page.getByRole('button',{name:'Open '+fixtureTitle}).click();await page.getByRole('button',{name:'Implementation',exact:true}).click();
 async function confirm(name:string){await page.getByLabel('Decision rationale').fill('Reviewed current synthetic record');await page.getByRole('checkbox').check();await page.getByRole('button',{name,exact:true}).click()}
 await page.getByLabel('Worker for Validate establishment').selectOption(fixtureWorkerId);await confirm('Assign milestones');
 await page.getByRole('button',{name:'Start task'}).click();await confirm('Confirm start');
 await page.getByRole('button',{name:'Add evidence'}).click();await page.getByLabel('Synthetic artifact reference').fill(fixtureArtifact);await page.getByLabel('Declared SHA-256').fill(fixtureHash);await page.getByLabel('Evidence description').fill('Synthetic evidence reviewed');await confirm('Register evidence');
 await page.getByRole('button',{name:'Complete task'}).click();await confirm('Confirm completion');
 await confirm('Request verification');await expect(page.getByText('Decision recorded by the server.')).toBeVisible();expect(writes).toBe(5);
});
