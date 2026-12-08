const test=require('node:test');const assert=require('node:assert/strict');
const {PrismaClient}=require('@prisma/client');
const {AccessService}=require('../dist/auth');
const {IngestionService}=require('../dist/ingestion');
const db=new PrismaClient();
test('disposable database: school isolation, ingestion and constraints',async()=>{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');
 try{
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}});
 const other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-002'}});
 const actor=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}});
 const source=await db.dataSource.findUniqueOrThrow({where:{code:'DEMO-ENROLMENT'}});
 const contract=await db.sourceContract.findFirstOrThrow({where:{sourceId:source.id}});
 const period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}});
 const access=new AccessService(db);
 const scope=await access.resolve(actor.id,'LEARNERS','registry:read','DEMO');
 assert.deepEqual(scope.institutionIds,[school.id]);assert.deepEqual(scope.jurisdictionIds,[]);
 await assert.rejects(()=>access.resolve(actor.id,'WORKFORCE','registry:read','DEMO'),e=>e.getStatus()===403);
 await assert.rejects(()=>access.resolve(actor.id,'LEARNERS','registry:read','WRONG'),e=>e.getStatus()===403);
 const service=new IngestionService(db,access);
 const row={institutionId:school.id,periodId:period.id,kind:'ENROLMENT',observedAt:'2026-02-01T00:00:00Z',payload:{level:'PRIMARY',gradeCode:'G1',sexCode:'F',count:20}};
 const data={sourceId:source.id,contractId:contract.id,domain:'LEARNERS',purpose:'DEMO',idempotencyKey:'integration-valid-001',rows:[row]};
 await assert.rejects(()=>service.create(actor.id,{...data,rows:[{...row,institutionId:other.id}]}),e=>e.getStatus()===403);
 const batch=await service.create(actor.id,data);
 assert.equal((await service.create(actor.id,data)).id,batch.id);
 await assert.rejects(()=>service.create(actor.id,{...data,rows:[{...row,payload:{...row.payload,count:21}}]}),e=>e.getStatus()===409);
 assert.equal((await service.validate(actor.id,{domain:'LEARNERS',purpose:'DEMO'},batch.id)).state,'VALIDATED');
 const bad=await service.create(actor.id,{...data,idempotencyKey:'integration-bad-001',rows:[{...row,payload:{...row.payload,count:-1}}]});
 assert.equal((await service.validate(actor.id,{domain:'LEARNERS',purpose:'DEMO'},bad.id)).state,'REVIEW_REQUIRED');
 assert.equal(await db.factRevision.count(),0);
 await assert.rejects(()=>db.$executeRaw`UPDATE "AcademicPeriod" SET term=9 WHERE id=${period.id}`);
 }finally{await db.$disconnect();}
});
