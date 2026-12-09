const test=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client');
const {WorkspaceService}=require('../dist/workspace');const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');const {IntelligenceService}=require('../dist/intelligence');const {AccessService}=require('../dist/auth');const {RiskService}=require('../dist/risk');const {RiskCaseService}=require('../dist/risk-cases');const {RiskPriorityService}=require('../dist/risk-priority');const {InterventionService}=require('../dist/interventions');const {InterventionGeographyService}=require('../dist/intervention-geography');
const db=new PrismaClient();
test('E18 real parser, four domain contracts, independent publication, resource permissions and suppression',async()=>{try{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');assert.ok(process.env.KEIC_ANALYTICS_URL);
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}}),other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-002'}}),period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}});
 const author=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}}),reviewer=await db.principal.findUniqueOrThrow({where:{subject:'demo-e07-reviewer'}});
 const a=await db.roleAssignment.findFirstOrThrow({where:{principalId:author.id,institutionId:school.id}}),r=await db.roleAssignment.findFirstOrThrow({where:{principalId:reviewer.id,institutionId:school.id}});
 for(const assignment of [a,r])for(const domain of ['LEARNERS','INFRASTRUCTURE','ICT','WORKFORCE'])await db.domainEntitlement.upsert({where:{assignmentId_domain_purpose_sensitivity:{assignmentId:assignment.id,domain,purpose:'DEMO',sensitivity:'INTERNAL'}},update:{},create:{assignmentId:assignment.id,domain,purpose:'DEMO',sensitivity:'INTERNAL'}});
 const risk=new RiskService(db),access=new AccessService(db),ws=new WorkspaceService(db,new GeographicIntelligenceService(db),new IntelligenceService(db,access),new RiskPriorityService(risk),new RiskCaseService(risk),new InterventionGeographyService(risk),new InterventionService(risk),risk);
 const base={rootId:school.id,periodId:period.id,purpose:'DEMO'};
 const cases=[
 ['INCLUSION','LEARNERS',{level:'SNE',gradeCode:'SNE_FOUNDATION',provisionMode:'STAGE_BASED',enrolled:50,supportRequired:30,supportPlanned:20,supportReceived:20},{level:'SNE',gradeCode:'SNE_FOUNDATION',provisionMode:'STAGE_BASED'},10,'inclusionFact'],
 ['INCLUSION','LEARNERS',{level:'PRIMARY',gradeCode:'G1',provisionMode:'MAINSTREAM',enrolled:50,supportRequired:3,supportPlanned:2,supportReceived:1},{level:'PRIMARY',gradeCode:'G1',provisionMode:'MAINSTREAM'},null,'inclusionFact'],
 ['INCLUSION_ACCESS','INFRASTRUCTURE',{categoryCode:'SANITATION',required:10,assessed:8,accessible:5},{categoryCode:'SANITATION'},5,'inclusionAccessFact'],
 ['INCLUSION_DEVICE','ICT',{categoryCode:'MOBILITY',required:10,available:7,functional:5},{categoryCode:'MOBILITY'},5,'inclusionDeviceFact'],
 ['INCLUSION_STAFF','WORKFORCE',{categoryCode:'SPECIALIST_TEACHER',required:10,deployed:5},{categoryCode:'SPECIALIST_TEACHER'},5,'inclusionStaffFact']
 ];
 for(const [kind,domain,payload,filters,gap,model] of cases){
  const source=await db.dataSource.findUniqueOrThrow({where:{code:'DEMO-'+kind+'-RETURN'}}),contract=await db.sourceContract.findFirstOrThrow({where:{sourceId:source.id}});
  const q={...base,domain},csv=['institutionCode,observedAt,'+Object.keys(payload).join(','),[school.code,'2026-02-01T00:00:00Z',...Object.values(payload)].join(',')].join('\r\n')+'\r\n';
  const input={...q,sourceId:source.id,contractId:contract.id,template:kind,fileFormat:'CSV',contentBase64:Buffer.from(csv).toString('base64'),idempotencyKey:randomUUID()};
  const b=await ws.dataFile(author.id,a.id,input);assert.equal((await ws.dataAction(author.id,a.id,b.id,{...q,action:'validate'})).state,'VALIDATED');
  await assert.rejects(()=>ws.dataAction(author.id,a.id,b.id,{...q,action:'approve'}),e=>[403,404].includes(e.getStatus()));
  await ws.dataAction(reviewer.id,r.id,b.id,{...q,action:'approve'});const pub=await ws.dataAction(reviewer.id,r.id,b.id,{...q,action:'publish'});
  const query={...q,kind,publicationVersion:pub.version,dimensions:JSON.stringify(filters)};
  const read=await ws.inclusion(author.id,a.id,query);assert.equal(read.localGap,gap);assert.match(read.lineageDigest,/^[a-f0-9]{64}$/);
  if(kind==='INCLUSION'){assert.deepEqual(read.rows,[]);assert.equal(read.quality.status,gap===null?'SUPPRESSED':'AVAILABLE');}
  else{assert.equal(read.rows[0].gap,gap);await assert.rejects(()=>ws.inclusion(author.id,a.id,{...query,budgetUnits:2}),e=>e.getStatus()===404);}
  await assert.rejects(()=>ws.inclusion(author.id,a.id,{...query,rootId:other.id}),e=>e.getStatus()===404);
  await assert.rejects(()=>ws.inclusion(author.id,a.id,{...query,kind:kind==='INCLUSION'?'INCLUSION_STAFF':'INCLUSION'}),e=>e.getStatus()===404);
  const fact=await db.factRevision.findFirstOrThrow({where:{batchId:b.id}});
  await assert.rejects(()=>db[model].delete({where:{factId:fact.id}}));
 }
 const p=await db.permission.upsert({where:{code:'scenario:optimise'},update:{},create:{code:'scenario:optimise',description:'Synthetic allocation scenario'}});
 await db.rolePermission.upsert({where:{roleId_permissionId:{roleId:a.roleId,permissionId:p.id}},update:{},create:{roleId:a.roleId,permissionId:p.id}});
 const latest=await db.dataPublication.findFirstOrThrow({orderBy:{version:'desc'}});
 const plan=await ws.inclusion(author.id,a.id,{...base,domain:'ICT',kind:'INCLUSION_DEVICE',publicationVersion:latest.version,dimensions:'{"categoryCode":"MOBILITY"}',budgetUnits:2});
 assert.equal(plan.plan.used,2);assert.equal(plan.plan.allocations[0].remaining,3);
 }finally{await db.$disconnect()}});
