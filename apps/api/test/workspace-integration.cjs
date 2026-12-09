const test=require('node:test');const assert=require('node:assert/strict');const {PrismaClient}=require('@prisma/client');const {WorkspaceService}=require('../dist/workspace');const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');const {IntelligenceService}=require('../dist/intelligence');const {AccessService}=require('../dist/auth');
const db=new PrismaClient();
test('workspace context isolates national, county, subcounty and institution assignments',async()=>{try{
 const root=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-KE'}}),kiambu=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-COUNTY-22'}}),other=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-COUNTY-47'}}),sub=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-KIKUYU'}});
 const national=await db.principal.findUniqueOrThrow({where:{subject:'demo-e09-national'}}),county=await db.principal.findUniqueOrThrow({where:{subject:'demo-e09-county'}}),hoi=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}});
 const n=await db.roleAssignment.findFirstOrThrow({where:{principalId:national.id,jurisdictionId:root.id}}),c=await db.roleAssignment.findFirstOrThrow({where:{principalId:county.id,jurisdictionId:kiambu.id}});
 const scde=await db.principal.create({data:{subject:'demo-e12-scde',issuer:'https://keic.invalid/test'}});
 const a=await db.roleAssignment.create({data:{principalId:scde.id,roleId:n.roleId,organisationId:n.organisationId,jurisdictionId:sub.id,authorityScheme:'DEMO',validFrom:new Date('2026-01-01'),grantedBy:'fixture',entitlements:{create:{domain:'LEARNERS',purpose:'DEMO',sensitivity:'INTERNAL'}}}});
 const service=new WorkspaceService(db,new GeographicIntelligenceService(db),new IntelligenceService(db,new AccessService(db)));
 const period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}}),pub=await db.dataPublication.findFirstOrThrow({orderBy:{version:'desc'}});
 const q={rootId:root.id,periodId:period.id,publicationVersion:pub.version,domain:'LEARNERS',purpose:'DEMO',metric:'reported_enrolment'};
 const context=await service.bootstrap(scde.id);assert.equal(context.contexts.length,1);assert.equal(context.contexts[0].root.id,sub.id);assert.deepEqual(context.contexts[0].grants.map(g=>g.domain),['LEARNERS']);
 assert.equal((await service.report(national.id,n.id,q)).items.length,47);
 const cr=await service.report(county.id,c.id,{...q,rootId:kiambu.id});assert.equal(cr.groupBy,'SUBCOUNTY');assert.deepEqual(cr.items.map(x=>x.id),[sub.id]);
 const sr=await service.report(scde.id,a.id,{...q,rootId:sub.id});assert.equal(sr.groupBy,'INSTITUTION');assert.equal(sr.items.length,2);assert.equal(sr.geometry.features.length,0);
 await assert.rejects(()=>service.report(county.id,c.id,q),e=>e.getStatus()===404);
 await assert.rejects(()=>service.report(county.id,c.id,{...q,rootId:other.id}),e=>e.getStatus()===404);
 await assert.rejects(()=>service.report(scde.id,a.id,{...q,rootId:kiambu.id}),e=>e.getStatus()===404);
 await assert.rejects(()=>service.report(county.id,n.id,q),e=>e.getStatus()===404);
 // A second valid assignment must not widen the explicitly selected context.
 const second=await db.roleAssignment.create({data:{principalId:county.id,roleId:n.roleId,organisationId:n.organisationId,jurisdictionId:root.id,authorityScheme:'DEMO',validFrom:new Date('2026-01-01'),grantedBy:'fixture',entitlements:{create:{domain:'LEARNERS',purpose:'DEMO',sensitivity:'INTERNAL'}}}});
 await assert.rejects(()=>service.report(county.id,c.id,q),e=>e.getStatus()===404);
 assert.equal((await service.report(county.id,second.id,q)).items.length,47);
 await db.roleAssignment.update({where:{id:second.id},data:{revokedAt:new Date()}});
 await assert.rejects(()=>service.report(county.id,second.id,q),e=>e.getStatus()===404);
 const hc=(await service.bootstrap(hoi.id)).contexts.find(x=>x.root.tier==='INSTITUTION');assert.ok(hc);
 assert.equal((await service.report(hoi.id,hc.id,{...q,rootId:hc.root.id})).kind,'INSTITUTION');
}finally{await db.$disconnect()}});
