const test=require('node:test');const assert=require('node:assert/strict');
const {PrismaClient}=require('@prisma/client');const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');
const db=new PrismaClient();
test('E09 synthetic geographic aggregation, 47 county register, scoped drill-down and proxy labels',async()=>{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');
 try{
 const root=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-KE'}});
 const sub=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-KIKUYU'}});
 const county=await db.jurisdiction.findUniqueOrThrow({where:{id:sub.parentId}});
 const period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}});
 const hoi=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}});
 const schoolRole=await db.roleAssignment.findFirstOrThrow({where:{principalId:hoi.id}});
 const pub=await db.dataPublication.findFirstOrThrow({orderBy:{version:'desc'}});
 const permission=await db.permission.upsert({where:{code:'indicator:geographic:read'},create:{code:'indicator:geographic:read',description:'Synthetic geographic read'},update:{}});
 const role=await db.accessRole.create({data:{organisationId:schoolRole.organisationId,code:'DEMO-E09-GEO',name:'Synthetic geographic officer',permissions:{create:{permissionId:permission.id}}}});
 const create=async(subject,jurisdictionId)=>{
  const actor=await db.principal.create({data:{subject,issuer:'https://keic.invalid/test'}});
  await db.roleAssignment.create({data:{principalId:actor.id,organisationId:schoolRole.organisationId,roleId:role.id,jurisdictionId,authorityScheme:'DEMO',validFrom:new Date('2026-01-01'),grantedBy:'fixture',entitlements:{create:{domain:'LEARNERS',purpose:'DEMO',sensitivity:'INTERNAL'}}}});
  return actor;
 };
 const national=await create('demo-e09-national',root.id),local=await create('demo-e09-county',county.id);
 const service=new GeographicIntelligenceService(db);
 const q={rootId:root.id,periodId:period.id,publicationVersion:pub.version,domain:'LEARNERS',purpose:'DEMO',metric:'reported_enrolment',groupBy:'COUNTY'};
 await assert.rejects(()=>service.evaluate(hoi.id,q),e=>e.getStatus()===404);
 await assert.rejects(()=>service.evaluate(local.id,q),e=>e.getStatus()===404);
 const report=await service.evaluate(national.id,q);
 assert.equal(report.items.length,47);assert.equal(report.geometry.features.length,0);assert.equal(report.geometryCoverage.missingOrInvalid,47);
 assert.equal(report.total.value,'225.000000');assert.equal(report.total.reportingInstitutions,1);assert.equal(report.total.expectedInstitutions,2);
 const kiambu=report.items.find(x=>x.id===county.id);assert.equal(kiambu.statistics.value,'225.000000');assert.equal(kiambu.statistics.status,'PARTIAL');
 assert.equal(report.items.filter(x=>x.statistics.status==='UNAVAILABLE').length,46);
 assert.equal(report.unmappedInstitutionCount,0);
 const drill=await service.evaluate(local.id,{...q,rootId:county.id,groupBy:'SUBCOUNTY'});
 assert.deepEqual(drill.items.map(x=>x.id),[sub.id]);
 const schools=await service.evaluate(local.id,{...q,rootId:sub.id,groupBy:'INSTITUTION'});
 assert.equal(schools.items.length,2);assert.equal(schools.items.filter(x=>x.statistics.value===null).length,1);
 // Geometries below are test-only coordinates, NOT actual county boundaries.
 await db.jurisdictionGeometryVersion.create({data:{jurisdictionId:county.id,version:1,geojson:{type:'Polygon',coordinates:[[[36,0],[37,0],[37,1],[36,0]]]},sourceRef:'synthetic geometry test',checksum:'test-fixture',status:'PROVISIONAL',proxy:true,validFrom:new Date('2026-01-01')}});
 const mapped=await service.evaluate(national.id,q);
 assert.equal(mapped.geometry.features.length,1);assert.equal(mapped.geometry.features[0].properties.geometryStatus,'PROXY');assert.equal(mapped.total.value,report.total.value);
 await assert.rejects(()=>service.evaluate(local.id,{...q,rootId:county.id,purpose:'OTHER',groupBy:'SUBCOUNTY'}),e=>e.getStatus()===404);
 }finally{await db.$disconnect();}
});
