const test=require('node:test');const assert=require('node:assert/strict');
const {PrismaClient}=require('@prisma/client');const {WorkspaceService}=require('../dist/workspace');const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');const {IntelligenceService}=require('../dist/intelligence');const {AccessService}=require('../dist/auth');const {RiskService}=require('../dist/risk');const {RiskCaseService}=require('../dist/risk-cases');const {RiskPriorityService}=require('../dist/risk-priority');const {InterventionService}=require('../dist/interventions');const {InterventionGeographyService}=require('../dist/intervention-geography');
const db=new PrismaClient();
test('E12 workspace governance: batch lifecycle, scope denial, rule register, inbox, export gate',async()=>{try{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}}),other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-002'}});
 const author=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}}),reviewer=await db.principal.findUniqueOrThrow({where:{subject:'demo-e07-reviewer'}});
 const a=await db.roleAssignment.findFirstOrThrow({where:{principalId:author.id,institutionId:school.id}}),r=await db.roleAssignment.findFirstOrThrow({where:{principalId:reviewer.id,institutionId:school.id}});
 for(const [roleId,codes] of [[a.roleId,['registry:read','import:read','report:export']],[r.roleId,['import:read']]])for(const code of codes){
  const p=await db.permission.upsert({where:{code},create:{code,description:code},update:{}});
  await db.rolePermission.upsert({where:{roleId_permissionId:{roleId,permissionId:p.id}},create:{roleId,permissionId:p.id},update:{}});
 }
 const risk=new RiskService(db),ws=new WorkspaceService(db,new GeographicIntelligenceService(db),new IntelligenceService(db,new AccessService(db)),new RiskPriorityService(risk),new RiskCaseService(risk),new InterventionGeographyService(risk),new InterventionService(risk),risk);
 const period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}});
 const source=await db.dataSource.findUniqueOrThrow({where:{code:'DEMO-ENROLMENT'}}),contract=await db.sourceContract.findFirstOrThrow({where:{sourceId:source.id}});
 const q={rootId:school.id,periodId:period.id,domain:'LEARNERS',purpose:'DEMO'};
 const list=await ws.dataRegister(author.id,a.id,q);assert.equal(list.canCreate,true);assert.ok(list.sources.some(s=>s.id===source.id));assert.deepEqual(list.institutions.map(x=>x.id),[school.id]);
 await assert.rejects(()=>ws.dataRegister(author.id,r.id,q),e=>e.getStatus()===404);
 const csv=(id,count)=>'institutionId,periodId,kind,observedAt,payload\n'+[id,period.id,'ENROLMENT','2026-02-01T00:00:00Z','"'+JSON.stringify({level:'PRIMARY',gradeCode:'G2',sexCode:'F',count}).replaceAll('"','""')+'"'].join(',');
 const input={...q,sourceId:source.id,contractId:contract.id,idempotencyKey:'e12-acceptance-correction',csv:csv(school.id,46)};
 await assert.rejects(()=>ws.dataCreate(author.id,a.id,{...input,csv:csv(other.id,46)}),e=>e.getStatus()===404);
 const batch=await ws.dataCreate(author.id,a.id,input);
 assert.equal((await ws.dataCreate(author.id,a.id,input)).id,batch.id);
 assert.equal((await ws.dataDetail(author.id,a.id,batch.id,q)).state,'RECEIVED');
 await ws.dataAction(author.id,a.id,batch.id,{...q,action:'validate'});
 assert.equal((await ws.dataDetail(author.id,a.id,batch.id,q)).state,'VALIDATED');
 await assert.rejects(()=>ws.dataAction(author.id,a.id,batch.id,{...q,action:'approve'}),e=>e.getStatus()===403);
 const original=await db.factRevision.findFirstOrThrow({where:{institutionId:school.id,periodId:period.id,state:'PUBLISHED',enrolment:{gradeCode:'G2',sexCode:'F'}},orderBy:{revision:'desc'}});
 await ws.dataCorrection(author.id,a.id,{...q,replacementBatchId:batch.id,factId:original.id,reason:'Synthetic acceptance correction'});
 await ws.dataAction(reviewer.id,r.id,batch.id,{...q,action:'approve'});
 await ws.dataAction(reviewer.id,r.id,batch.id,{...q,action:'publish'});
 const published=await ws.dataDetail(author.id,a.id,batch.id,q);assert.equal(published.state,'PUBLISHED');assert.equal(published.facts.length,1);
 const wr={...q,domain:'WORKFORCE'};const rules=await ws.rules(author.id,a.id,wr);assert.ok(rules.items.length>0);assert.ok(rules.definitions.length>0);
 const inbox=await ws.inbox(author.id,a.id,wr);assert.ok(inbox.items.length>0);
 const admin=await ws.administration(author.id,a.id,q);assert.deepEqual(admin.institutions.map(i=>i.id),[school.id]);assert.equal(admin.permissions.assign,false);assert.equal(admin.permissions.createSchool,false);
 await assert.rejects(()=>ws.administration(author.id,a.id,{...q,rootId:other.id}),e=>e.getStatus()===404);
 const latest=await db.dataPublication.findFirstOrThrow({orderBy:{version:'desc'}});
 await assert.rejects(()=>ws.exportReport(author.id,a.id,{...q,metric:'reported_enrolment',publicationVersion:latest.version}),e=>e.getStatus()===409);
 }finally{await db.$disconnect()}});
