const test=require('node:test');const assert=require('node:assert/strict');
const {PrismaClient}=require('@prisma/client');const {AccessService}=require('../dist/auth');const {IngestionService}=require('../dist/ingestion');const {PublicationService}=require('../dist/publication');
const db=new PrismaClient();const api=require('../lib/synthetic/api-client.cjs')();
test('E07 independent approval, immutable correction and atomic conflict rollback',async()=>{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');
 try{
 await require('../dist/domain/service-role').assertSyntheticApiRole(api);
 for(const q of ['DELETE FROM "AuditEvent" WHERE false','UPDATE "Principal" SET active=false WHERE false','UPDATE "FactRevision" SET state=\'DRAFT\' WHERE false','CREATE TABLE public.forbidden_api_test(id int)','SELECT * FROM "_prisma_migrations"'])await assert.rejects(()=>api.$executeRawUnsafe(q),e=>e.code==='P2010'&&e.meta?.code==='42501');
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}});
 const actor=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}});
 const assignment=await db.roleAssignment.findFirstOrThrow({where:{principalId:actor.id},include:{entitlements:true}});
 const reviewer=await db.principal.create({data:{subject:'demo-e07-reviewer',issuer:'https://keic.invalid/test'}});
 const role=await db.accessRole.create({data:{organisationId:assignment.organisationId,code:'DEMO-E07-REVIEWER',name:'Synthetic reviewer'}});
 for(const code of ['import:approve','import:publish','correction:review','correction:request']){
  const p=await db.permission.upsert({where:{code},create:{code,description:code},update:{}});
  await db.rolePermission.create({data:{roleId:role.id,permissionId:p.id}});
  if(code==='correction:request'||code==='import:approve')await db.rolePermission.upsert({where:{roleId_permissionId:{roleId:assignment.roleId,permissionId:p.id}},create:{roleId:assignment.roleId,permissionId:p.id},update:{}});
 }
 await db.roleAssignment.create({data:{principalId:reviewer.id,organisationId:assignment.organisationId,roleId:role.id,institutionId:school.id,authorityScheme:'DEMO',validFrom:new Date('2026-01-01'),grantedBy:'fixture',entitlements:{create:{domain:'LEARNERS',purpose:'DEMO',sensitivity:'INTERNAL'}}}});
 const access=new AccessService(api),ingest=new IngestionService(api,access),service=new PublicationService(api,access);
 const source=await db.dataSource.findUniqueOrThrow({where:{code:'DEMO-ENROLMENT'}}),contract=await db.sourceContract.findFirstOrThrow({where:{sourceId:source.id}}),period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}});
 const q={domain:'LEARNERS',purpose:'DEMO'};
 const mk=async(key,count,sex='F')=>{
  const b=await ingest.create(actor.id,{...q,sourceId:source.id,contractId:contract.id,idempotencyKey:key,rows:[{institutionId:school.id,periodId:period.id,kind:'ENROLMENT',observedAt:'2026-02-01T00:00:00Z',payload:{level:'PRIMARY',gradeCode:'G2',sexCode:sex,count}}]});
  await ingest.validate(actor.id,q,b.id);return b.id;
 };
 const b=await mk('e07-first-001',40);
 await assert.rejects(()=>service.approve(actor.id,b,q),e=>e.getStatus()===403);
 await assert.rejects(()=>service.publish(reviewer.id,b,q),e=>e.getStatus()===409);
 await service.approve(reviewer.id,b,q);
 const first=await service.publish(reviewer.id,b,q);
 const old=await db.factRevision.findFirstOrThrow({where:{batchId:b},include:{enrolment:true}});
 assert.equal(old.enrolment.count,40);
 const conflict=await mk('e07-conflict-001',50);
 await service.approve(reviewer.id,conflict,q);
 await assert.rejects(()=>service.publish(reviewer.id,conflict,q),e=>e.getStatus()===409);
 assert.equal(await db.dataPublication.count(),1);
 assert.equal(await db.factRevision.count({where:{batchId:conflict}}),0);
 const replacement=await mk('e07-correct-001',45);
 const req=await service.request(actor.id,{...q,replacementBatchId:replacement,factId:old.id,reason:'Synthetic correction'});
 await service.approve(reviewer.id,replacement,q);
 const second=await service.publish(reviewer.id,replacement,q);
 assert.equal(second.version,first.version+1);
 const fresh=await db.factRevision.findFirstOrThrow({where:{batchId:replacement},include:{enrolment:true}});
 assert.equal(fresh.revision,2);assert.equal(fresh.supersedesId,old.id);assert.equal(fresh.enrolment.count,45);
 assert.equal((await db.enrolmentFact.findUniqueOrThrow({where:{factId:old.id}})).count,40);
 assert.equal((await db.publicationEntry.findFirstOrThrow({where:{publicationId:first.publicationId}})).factId,old.id);
 assert.equal((await db.publicationEntry.findFirstOrThrow({where:{publicationId:second.publicationId}})).factId,fresh.id);
 assert.equal((await db.correctionRequest.findUniqueOrThrow({where:{id:req.id}})).state,'RESOLVED');
 assert.equal(await db.outboxEvent.count({where:{eventType:'snapshot.published'}}),2);
 await assert.rejects(()=>db.enrolmentFact.update({where:{factId:old.id},data:{count:99}}));
 await assert.rejects(()=>db.publicationEntry.deleteMany({where:{publicationId:first.publicationId}}));
 const bad=await mk('e07-bad-001',-1,'M');
 await assert.rejects(()=>service.approve(reviewer.id,bad,q),e=>e.getStatus()===409);
 const issue=await db.validationIssue.findFirstOrThrow({where:{batchId:bad}});
 const fixed=await mk('e07-fixed-001',20,'M');
 await service.request(actor.id,{...q,replacementBatchId:fixed,issueId:issue.id,reason:'Replace invalid synthetic row'});
 await service.approve(reviewer.id,fixed,q);await service.publish(reviewer.id,fixed,q);
 assert.equal((await db.validationIssue.findUniqueOrThrow({where:{id:issue.id}})).state,'RESOLVED');
 assert.equal((await db.importBatch.findUniqueOrThrow({where:{id:bad}})).state,'REVIEW_REQUIRED');
 }finally{await api.$disconnect();await db.$disconnect();}
});
