const test=require('node:test');const assert=require('node:assert/strict');
const {PrismaClient}=require('@prisma/client');const {RiskService}=require('../dist/risk');const {AccessService}=require('../dist/auth');
const {IngestionService}=require('../dist/ingestion');const {PublicationService}=require('../dist/publication');
const {OutboxWorker}=require('../dist/worker/outbox');const {materialise}=require('../dist/worker/materialise');
const db=new PrismaClient();
test('E10 independent rule approval, quality gate, immutable evaluation and deduplicated breach after correction',async()=>{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');
 try{
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}});
 const other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-002'}});
 const author=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}});
 const reviewer=await db.principal.findUniqueOrThrow({where:{subject:'demo-e07-reviewer'}});
 const a=await db.roleAssignment.findFirstOrThrow({where:{principalId:author.id}});
 const r=await db.roleAssignment.findFirstOrThrow({where:{principalId:reviewer.id}});
 for(const code of ['risk:rule:draft','risk:rule:approve','risk:evaluate']){
  const p=await db.permission.upsert({where:{code},create:{code,description:code},update:{}});
  for(const roleId of [a.roleId,r.roleId])await db.rolePermission.upsert({where:{roleId_permissionId:{roleId,permissionId:p.id}},create:{roleId,permissionId:p.id},update:{}});
 }
 const worker=new OutboxWorker(db,materialise);
 assert.equal(await worker.once(),'DELIVERED');assert.equal(await worker.once(),'DELIVERED');assert.equal(await worker.once(),'IDLE');
 const def=await db.indicatorDefinition.findUniqueOrThrow({where:{code_version:{code:'teacher_coverage',version:1}}});
 const latest=await db.dataPublication.findFirstOrThrow({orderBy:{version:'desc'}});
 const snapshot=await db.analyticalSnapshot.findFirstOrThrow({where:{definitionId:def.id,publicationId:latest.id,institutionId:school.id,purpose:'DEMO'}});
 const risk=new RiskService(db),scope={institutionId:school.id,domain:'WORKFORCE',purpose:'DEMO'};
 const draft={...scope,definitionId:def.id,name:'Synthetic coverage threshold',operator:'LT',threshold:'80',minimumCoverage:100,maxAgeHours:87600,severity:'HIGH',dimensions:'{"staffCategory":"ALL","measureUnit":"HEADCOUNT"}'};
 const evaluation={...scope,indicatorId:snapshot.id};
 const stale=await risk.draft(author.id,draft);
 await assert.rejects(()=>risk.evaluate(author.id,stale.id,evaluation),e=>e.getStatus()===409);
 await assert.rejects(()=>risk.approve(author.id,stale.id,{...scope,rationale:'self approval attempt'}),e=>e.getStatus()===403);
 await risk.approve(reviewer.id,stale.id,{...scope,rationale:'Synthetic independent review'});
 const failed=await risk.evaluate(author.id,stale.id,evaluation);
 assert.equal(failed.result,'INSUFFICIENT_DATA');assert.equal(failed.caseId,null);assert.equal(await db.riskCase.count(),0);
 // Test-only refresh policy override; not an approved real-data SLA.
 const source=await db.dataSource.findUniqueOrThrow({where:{code:'DEMO-WORKFORCE-E08'}});
 await db.dataSource.update({where:{id:source.id},data:{refreshHours:87600}});
 const good=await risk.draft(author.id,draft);
 await risk.approve(reviewer.id,good.id,{...scope,rationale:'Synthetic fresh policy fixture'});
 await assert.rejects(()=>risk.evaluate(author.id,good.id,{...evaluation,institutionId:other.id}),e=>e.getStatus()===404);
 const first=await risk.evaluate(author.id,good.id,evaluation);
 assert.equal(first.result,'BREACH');assert.ok(first.caseId);
 assert.equal((await risk.evaluate(author.id,good.id,evaluation)).replayed,true);
 assert.equal(await db.riskCase.count(),1);
 await assert.rejects(()=>db.riskEvaluation.update({where:{id:first.id},data:{explanation:'rewrite'}}));
 await assert.rejects(()=>db.riskRuleVersion.update({where:{id:good.id},data:{threshold:1}}));
 const access=new AccessService(db),ingest=new IngestionService(db,access),publish=new PublicationService(db,access);
 const contract=await db.sourceContract.findFirstOrThrow({where:{sourceId:source.id}});
 const old=await db.factRevision.findFirstOrThrow({where:{institutionId:school.id,periodId:snapshot.periodId,domain:'WORKFORCE',state:'PUBLISHED'}});
 const wq={domain:'WORKFORCE',purpose:'DEMO'};
 const batch=await ingest.create(author.id,{...wq,sourceId:source.id,contractId:contract.id,idempotencyKey:'e10-risk-correction-001',rows:[{institutionId:school.id,periodId:snapshot.periodId,kind:'WORKFORCE',observedAt:'2026-02-01T00:00:00Z',payload:{staffCategory:'ALL',measureUnit:'HEADCOUNT',deployed:14,required:20}}]});
 await ingest.validate(author.id,wq,batch.id);
 await publish.request(author.id,{...wq,replacementBatchId:batch.id,factId:old.id,reason:'Synthetic correction'});
 await publish.approve(reviewer.id,batch.id,wq);
 const pub=await publish.publish(reviewer.id,batch.id,wq);
 assert.equal(await worker.once(),'DELIVERED');
 const secondSnapshot=await db.analyticalSnapshot.findFirstOrThrow({where:{definitionId:def.id,publicationId:pub.publicationId,institutionId:school.id,purpose:'DEMO'}});
 const second=await risk.evaluate(author.id,good.id,{...scope,indicatorId:secondSnapshot.id});
 assert.equal(second.result,'BREACH');assert.equal(second.caseId,first.caseId);
 assert.equal(await db.riskEvaluation.count({where:{caseId:first.caseId}}),2);
 assert.equal(await db.outboxEvent.count({where:{eventType:'risk.case.opened',aggregateId:first.caseId}}),1);
 assert.equal((await db.riskCase.findUniqueOrThrow({where:{id:first.caseId}})).state,'OPEN');
 }finally{await db.$disconnect();}
});
