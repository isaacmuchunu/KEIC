const test=require('node:test');const assert=require('node:assert/strict');
const {PrismaClient}=require('@prisma/client');
const {AccessService}=require('../dist/auth');
const {IntelligenceService}=require('../dist/intelligence');
const db=new PrismaClient();
test('E08 reads exact historical publication and denies cross-school access',async()=>{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');
 try{
 const actor=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}});
 const a=await db.roleAssignment.findFirstOrThrow({where:{principalId:actor.id}});
 const p=await db.permission.upsert({where:{code:'indicator:read'},create:{code:'indicator:read',description:'Synthetic indicator read'},update:{}});
 await db.rolePermission.upsert({where:{roleId_permissionId:{roleId:a.roleId,permissionId:p.id}},create:{roleId:a.roleId,permissionId:p.id},update:{}});
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}});
 const other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-002'}});
 const period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}});
 const service=new IntelligenceService(db,new AccessService(db));
 const q={domain:'LEARNERS',purpose:'DEMO',institutionId:school.id,periodId:period.id,publicationVersion:1,metric:'reported_enrolment',dimensions:JSON.stringify({gradeCode:'G2',sexCode:'F'})};
 const first=await service.evaluate(actor.id,q),second=await service.evaluate(actor.id,{...q,publicationVersion:2});
 assert.equal(first.value,'40.000000');assert.equal(second.value,'45.000000');
 assert.notDeepEqual(first.factIds,second.factIds);
 assert.equal(first.definitionStatus,'DRAFT_SYNTHETIC');
 await assert.rejects(()=>service.evaluate(actor.id,{...q,institutionId:other.id}),e=>e.getStatus()===404);
 await assert.rejects(()=>service.evaluate(actor.id,{...q,dimensions:'{"unknown":"value"}'}),e=>e.getStatus()===400);
 await assert.rejects(()=>service.evaluate(actor.id,{...q,purpose:'UNAUTHORISED'}),e=>[403,404].includes(e.getStatus()));
 const absent=await service.evaluate(actor.id,{...q,dimensions:'{"gradeCode":"G6"}'});
 assert.equal(absent.status,'UNAVAILABLE');assert.equal(absent.value,null);
 }finally{await db.$disconnect();}
});
