const test=require('node:test');const assert=require('node:assert/strict');const {PrismaClient}=require('@prisma/client');
const {RiskService}=require('../dist/risk');const {RiskCaseService}=require('../dist/risk-cases');const {InterventionService}=require('../dist/interventions');
const db=new PrismaClient();
test('E11 evidence-bound proposal, revision, distinct approvals and monetary authority',async()=>{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');
 try{
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}});
 const other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-002'}});
 const author=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}});
 const reviewer=await db.principal.findUniqueOrThrow({where:{subject:'demo-e07-reviewer'}});
 const a=await db.roleAssignment.findFirstOrThrow({where:{principalId:author.id,institutionId:school.id}});
 const r=await db.roleAssignment.findFirstOrThrow({where:{principalId:reviewer.id,institutionId:school.id}});
 const finance=await db.principal.create({data:{issuer:'https://keic.invalid/test',subject:'demo-e11-finance'}});
 const f=await db.roleAssignment.create({data:{principalId:finance.id,organisationId:r.organisationId,roleId:r.roleId,institutionId:school.id,authorityScheme:'DEMO',validFrom:new Date('2026-01-01'),grantedBy:'fixture',entitlements:{create:{domain:'WORKFORCE',purpose:'DEMO',sensitivity:'INTERNAL'}}}});
 for(const code of ['intervention:draft','intervention:review','intervention:approve','intervention:read']){
 const p=await db.permission.upsert({where:{code},create:{code,description:code},update:{}});
 for(const roleId of [a.roleId,r.roleId])await db.rolePermission.upsert({where:{roleId_permissionId:{roleId,permissionId:p.id}},create:{roleId,permissionId:p.id},update:{}});
 }
 const risk=new RiskService(db),cases=new RiskCaseService(risk),service=new InterventionService(risk);
 const scope={institutionId:school.id,domain:'WORKFORCE',purpose:'DEMO'};
 const c=await db.riskCase.findFirstOrThrow({where:{institutionId:school.id},include:{evaluations:{orderBy:{evaluatedAt:'desc'}}}});
 const baseline=c.evaluations[0];
 const proposal={...scope,caseId:c.id,category:'STAFFING_REVIEW',evidenceEvaluationId:baseline.id,title:'Synthetic staffing reconciliation',rationale:'Review observed staffing deficit with authorised officers.',expectedOutcome:'Improve reported staffing coverage following review.',estimatedCost:'1000.00',targetValue:'90',targetDirection:'HIGHER',deadline:new Date(Date.now()+86400000*30).toISOString(),milestones:[{title:'Validate staffing establishment',dueAt:new Date(Date.now()+86400000*7).toISOString()}]};
 await assert.rejects(()=>service.create(author.id,proposal),e=>e.getStatus()===409);
 await cases.mutate(reviewer.id,c.id,{...scope,action:'verify',expectedVersion:c.version,rationale:'Synthetic independent review for E11 fixture',evidenceId:baseline.id});
 assert.equal((await service.recommend(author.id,c.id,scope)).operationalAction,false);
 await assert.rejects(()=>service.create(author.id,{...proposal,targetDirection:'LOWER',targetValue:'20'}),e=>e.getStatus()===400);
 const i=await service.create(author.id,proposal);
 const action=(who,version,action)=>service.mutate(who,i.id,{...scope,expectedVersion:version,action,rationale:'Synthetic workflow transition'});
 await assert.rejects(()=>action(author.id,0,'review'),e=>e.getStatus()===403);
 await action(author.id,0,'submit');await action(reviewer.id,1,'review');
 const authority=async(assignmentId,action,monetaryLimit)=>db.approvalAuthority.create({data:{assignmentId,category:proposal.category,action,monetaryLimit,validFrom:new Date('2026-01-01')}});
 const tech=await authority(r.id,'TECHNICAL',1000),weak=await authority(r.id,'TECHNICAL',500),fin=await authority(f.id,'FINANCIAL',1000),self=await authority(a.id,'TECHNICAL',1000);
 let p=(await service.detail(author.id,i.id,scope)).proposals[0];
 const decide=(who,version,authorityId,decision='APPROVE',proposalId=p.id)=>service.decide(who,i.id,{...scope,expectedVersion:version,authorityId,decision,proposalId,rationale:'Synthetic stage approval decision'});
 await assert.rejects(()=>decide(author.id,2,self.id),e=>e.getStatus()===403);
 await assert.rejects(()=>decide(reviewer.id,2,weak.id),e=>e.getStatus()===403);
 await assert.rejects(()=>decide(finance.id,2,fin.id),e=>e.getStatus()===403);
 assert.equal((await decide(reviewer.id,2,tech.id,'REQUEST_REVISION')).state,'REVISION_REQUIRED');
 await assert.rejects(()=>action(author.id,3,'submit'),e=>e.getStatus()===409);
 const {caseId,category,...revision}=proposal;
 await service.revise(author.id,i.id,{...revision,estimatedCost:'800',expectedVersion:3});
 await action(author.id,4,'submit');await action(reviewer.id,5,'review');
 const old=p.id;p=(await service.detail(author.id,i.id,scope)).proposals[0];
 assert.notEqual(old,p.id);assert.equal(p.revision,2);
 await assert.rejects(()=>decide(reviewer.id,6,tech.id,'APPROVE',old),e=>e.getStatus()===409);
 assert.equal((await decide(reviewer.id,6,tech.id)).state,'UNDER_REVIEW');
 await assert.rejects(()=>decide(reviewer.id,7,tech.id),e=>e.getStatus()===403);
 assert.equal((await decide(finance.id,7,fin.id)).state,'APPROVED');
 assert.equal((await service.detail(author.id,i.id,scope)).proposals[0].decisions.length,2);
 await assert.rejects(()=>db.interventionProposal.update({where:{id:p.id},data:{estimatedCost:1}}));
 await assert.rejects(()=>service.detail(author.id,i.id,{...scope,institutionId:other.id}),e=>e.getStatus()===404);
 assert.equal((await service.list(author.id,{...scope,limit:50})).items.length,1);
 assert.equal(await db.interventionTask.count({where:{interventionId:i.id}}),0);
 }finally{await db.$disconnect();}
});
