const test=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client');
const {WorkspaceService}=require('../dist/workspace');const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');const {IntelligenceService}=require('../dist/intelligence');const {AccessService}=require('../dist/auth');const {RiskService}=require('../dist/risk');const {RiskCaseService}=require('../dist/risk-cases');const {RiskPriorityService}=require('../dist/risk-priority');const {InterventionService}=require('../dist/interventions');const {InterventionGeographyService}=require('../dist/intervention-geography');
const db=new PrismaClient();
test('KEMIS synthetic master preview matches existing scope, quarantines unmapped codes and never mutates school registry',async()=>{try{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');const f=await require('../lib/synthetic/school-master.cjs')(db);
 const risk=new RiskService(db),ws=new WorkspaceService(db,new GeographicIntelligenceService(db),new IntelligenceService(db,new AccessService(db)),new RiskPriorityService(risk),new RiskCaseService(risk),new InterventionGeographyService(risk),new InterventionService(risk),risk);
 const q={rootId:f.sub.id,periodId:f.period.id,domain:'LEARNERS',purpose:'DEMO',sourceId:f.source.id,contractId:f.contract.id,idempotencyKey:randomUUID(),template:'SCHOOL_MASTER',fileFormat:'CSV',contentBase64:Buffer.from(f.csv).toString('base64')};
 await assert.rejects(()=>ws.schoolMasterPreview(f.actor.id,f.assignment.id,q),e=>e.getStatus()===404);
 await db.dataSource.update({where:{id:f.source.id},data:{enabled:true}});
 try{
  const before=await db.institution.findMany({orderBy:{id:'asc'}});
  const result=await ws.schoolMasterPreview(f.actor.id,f.assignment.id,q);assert.equal(result.registryChanged,false);assert.deepEqual(result.items.map(i=>i.status),['MATCHED','UNRESOLVED_IDENTIFIER']);
  const change=await ws.schoolMasterPreview(f.actor.id,f.assignment.id,{...q,contentBase64:Buffer.from(f.csv.replace(f.school.name,'Synthetic changed name')).toString('base64')});assert.deepEqual(change.items[0].differences,['NAME']);
  const list=await ws.dataRegister(f.actor.id,f.assignment.id,q);assert.equal(list.sources.find(x=>x.id===f.source.id).contracts[0].schoolMaster,true);
  const hoi=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}}),grant=await db.roleAssignment.findFirstOrThrow({where:{principalId:hoi.id,institutionId:f.school.id}});
  await assert.rejects(()=>ws.schoolMasterPreview(hoi.id,grant.id,{...q,rootId:f.school.id}),e=>e.getStatus()===404);
  await assert.rejects(()=>ws.dataFile(f.actor.id,f.assignment.id,q),e=>e.getStatus()===400);
  assert.deepEqual(await db.institution.findMany({orderBy:{id:'asc'}}),before);
 }finally{await db.dataSource.update({where:{id:f.source.id},data:{enabled:false}});}
 }finally{await db.$disconnect()}});
