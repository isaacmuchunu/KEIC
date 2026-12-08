const test=require('node:test');const assert=require('node:assert/strict');
const {PrismaClient}=require('@prisma/client');const {RiskService}=require('../dist/risk');const {RiskCaseService}=require('../dist/risk-cases');const {RiskPriorityService}=require('../dist/risk-priority');const {riskWorker,RISK_HANDLER}=require('../dist/worker/risk-worker');const {DashboardService}=require('../dist/dashboard');const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');
const db=new PrismaClient();
test('E10 lifecycle: revision, queue, worker, assignment, independent verification and closure',async()=>{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');
 try{
 const author=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}});
 const reviewer=await db.principal.findUniqueOrThrow({where:{subject:'demo-e07-reviewer'}});
 const national=await db.principal.findUniqueOrThrow({where:{subject:'demo-e09-national'}});
 const county=await db.principal.findUniqueOrThrow({where:{subject:'demo-e09-county'}});
 const root=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-KE'}});
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}});
 const other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-002'}});
 const a=await db.roleAssignment.findFirstOrThrow({where:{principalId:author.id,institutionId:school.id}}),r=await db.roleAssignment.findFirstOrThrow({where:{principalId:reviewer.id,institutionId:school.id}}),n=await db.roleAssignment.findFirstOrThrow({where:{principalId:national.id}});
 for(const code of ['risk:case:read','risk:case:work','risk:case:assign','risk:case:verify','risk:rule:read','risk:case:geographic:read']){
  const p=await db.permission.upsert({where:{code},create:{code,description:code},update:{}});
  for(const roleId of code==='risk:case:geographic:read'?[n.roleId]:[a.roleId,r.roleId])await db.rolePermission.upsert({where:{roleId_permissionId:{roleId,permissionId:p.id}},create:{roleId,permissionId:p.id},update:{}});
 }
 const risk=new RiskService(db),cases=new RiskCaseService(risk),priority=new RiskPriorityService(risk),dash=new DashboardService(db,new GeographicIntelligenceService(db),priority);
 const scope={institutionId:school.id,domain:'WORKFORCE',purpose:'DEMO'};
 const c=await db.riskCase.findFirstOrThrow({where:{institutionId:school.id},include:{rule:true,evaluations:{orderBy:{evaluatedAt:'desc'}}}});
 const good=await db.riskRuleVersion.findFirstOrThrow({where:{ruleId:c.ruleId,state:'APPROVED'}});
 const stale=await db.riskRuleVersion.findFirstOrThrow({where:{ruleId:{not:c.ruleId},state:'APPROVED',rule:{scopeKey:'INSTITUTION:'+school.id}}});
 await risk.retire(reviewer.id,stale.id,{...scope,rationale:'Retire stale fixture rule'});
 const q={rootId:root.id,periodId:c.periodId,domain:'WORKFORCE',purpose:'DEMO',limit:25};
 assert.equal((await priority.read(national.id,q)).activeCount,1);
 await assert.rejects(()=>priority.read(author.id,q),e=>e.getStatus()===404);
 await assert.rejects(()=>priority.read(county.id,q),e=>e.getStatus()===404);
 const d=await cases.detail(author.id,c.id,scope);assert.equal(d.evidence.length,2);
 await assert.rejects(()=>cases.detail(author.id,c.id,{...scope,institutionId:other.id}),e=>e.getStatus()===404);
 const dueAt=new Date(Date.now()+86400000).toISOString();
 const action=(actor,version,action,extra={})=>cases.mutate(actor,c.id,{...scope,expectedVersion:version,action,rationale:'Synthetic lifecycle evidence',...extra});
 await assert.rejects(()=>action(author.id,0,'acknowledge'),e=>e.getStatus()===403);
 assert.equal((await action(reviewer.id,0,'assign',{ownerId:author.id,dueAt})).version,1);
 await assert.rejects(()=>action(author.id,0,'acknowledge'),e=>e.getStatus()===409);
 assert.equal((await action(author.id,1,'acknowledge')).state,'ACKNOWLEDGED');
 assert.equal((await action(author.id,2,'review')).state,'UNDER_REVIEW');
 await assert.rejects(()=>action(author.id,3,'verify',{evidenceId:c.evaluations[0].id}),e=>e.getStatus()===403);
 assert.equal((await action(reviewer.id,3,'verify',{evidenceId:c.evaluations[0].id})).state,'VERIFIED');
 await assert.rejects(()=>action(reviewer.id,4,'escalate',{ownerId:reviewer.id,dueAt}),e=>e.getStatus()===409);
 // Fixture-only clock adjustment to exercise overdue escalation (no API bypass in deployed system).
 await db.riskCase.update({where:{id:c.id},data:{reviewDueAt:new Date(0)}});
 assert.equal((await action(reviewer.id,4,'escalate',{ownerId:reviewer.id,dueAt})).version,5);
 assert.equal((await action(author.id,5,'assign',{ownerId:author.id,dueAt})).version,6);
 assert.equal(await db.notificationRecord.count({where:{templateCode:'RISK_CASE_ASSIGNED',eventKey:{startsWith:c.id+':'}}}),3);
 await assert.rejects(()=>action(reviewer.id,6,'resolve',{evidenceId:c.evaluations[0].id}),e=>e.getStatus()===409);
 const next=await risk.revise(author.id,good.id,{...scope,threshold:'65',operator:'LT',minimumCoverage:100,maxAgeHours:87600,severity:'HIGH'});
 assert.equal(next.version,2);
 await assert.rejects(()=>risk.approve(author.id,next.id,{...scope,rationale:'Self approval attempt'}),e=>e.getStatus()===403);
 await risk.approve(reviewer.id,next.id,{...scope,rationale:'Synthetic successor approval'});
 assert.equal((await db.riskRuleVersion.findUniqueOrThrow({where:{id:good.id}})).state,'RETIRED');
 assert.equal((await risk.list(author.id,{...scope,ruleId:c.ruleId})).items[0].versions.length,2);
 process.env.KEIC_RISK_WORKER_PRINCIPAL_ID=author.id;
 const worker=riskWorker(db,author.id);
 let processed=0;
 for(let i=0;i<30;i++){const result=await worker.once();if(result==='IDLE')break;assert.equal(result,'DELIVERED');processed++;}
 assert.ok(processed>0);
 const clear=await db.riskEvaluation.findFirstOrThrow({where:{ruleVersionId:next.id,result:'CLEAR'}});
 assert.equal(clear.caseId,null);assert.equal(await db.riskCase.count(),1);
 assert.ok(await db.eventReceipt.count({where:{handler:RISK_HANDLER}})>0);
 assert.equal((await action(reviewer.id,6,'resolve',{evidenceId:clear.id})).state,'RESOLVED');
 assert.equal((await action(reviewer.id,7,'close')).state,'CLOSED');
 assert.equal((await priority.read(national.id,q)).activeCount,0);
 assert.equal((await action(reviewer.id,8,'reopen')).state,'UNDER_REVIEW');
 const view=await priority.read(national.id,q);assert.equal(view.activeCount,1);
 assert.equal(view.feedback.interpretation,'CASE_DISPOSITIONS_NOT_MODEL_ACCURACY');
 const latest=await db.dataPublication.findFirstOrThrow({orderBy:{version:'desc'}});
 const overview=await dash.overview(national.id,{rootId:root.id,periodId:c.periodId,publicationVersion:latest.version,groupBy:'COUNTY',purpose:'DEMO',includePriority:true,layers:[{domain:'WORKFORCE',metric:'teacher_coverage',dimensions:'{"staffCategory":"ALL","measureUnit":"HEADCOUNT"}'}]});
 assert.equal(overview.prioritySignals.domains[0].activeCount,1);
 assert.equal((await risk.quality(author.id,scope)).classification,'DATA_QUALITY_NOT_SUBSTANTIVE_RISK');
 assert.equal((await cases.list(author.id,{...scope,limit:10})).items.length,1);
 const history=await db.riskCaseTransition.findMany({where:{caseId:c.id},orderBy:{sequence:'asc'}});
 assert.deepEqual(history.map(x=>x.sequence),[0,1,2,3,4,5,6,7,8,9]);
 }finally{delete process.env.KEIC_RISK_WORKER_PRINCIPAL_ID;await db.$disconnect();}
});
