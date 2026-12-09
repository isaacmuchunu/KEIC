const test=require('node:test');const assert=require('node:assert/strict');const {createHash}=require('node:crypto');const {PrismaClient}=require('@prisma/client');
const {WorkspaceService}=require('../dist/workspace');const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');const {IntelligenceService}=require('../dist/intelligence');const {AccessService}=require('../dist/auth');const {RiskService}=require('../dist/risk');const {RiskCaseService}=require('../dist/risk-cases');const {RiskPriorityService}=require('../dist/risk-priority');const {InterventionService}=require('../dist/interventions');const {InterventionGeographyService}=require('../dist/intervention-geography');
const db=new PrismaClient();const api=require('../lib/synthetic/api-client.cjs')();
test('versioned synthetic reporting: quality gate, independent decision, immutable content, verified format download',async()=>{try{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');assert.equal(process.env.KEIC_SYNTHETIC_REPORTS,'true');
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}}),other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-002'}});
 const org=await db.organisation.findUniqueOrThrow({where:{code:'DEMO-MOE'}}),period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}});
 const make=async(label,codes,institutionId=school.id)=>{const principal=await db.principal.create({data:{subject:'demo-e13-report-'+label,issuer:'https://keic.invalid/test'}});const role=await db.accessRole.create({data:{organisationId:org.id,code:'DEMO-E13-REPORT-'+label.toUpperCase(),name:'Synthetic report '+label}});
 for(const code of codes){const p=await db.permission.upsert({where:{code},create:{code,description:code},update:{}});await db.rolePermission.create({data:{roleId:role.id,permissionId:p.id}});}
 const a=await db.roleAssignment.create({data:{principalId:principal.id,organisationId:org.id,roleId:role.id,institutionId,authorityScheme:'DEMO',validFrom:new Date('2026-01-01'),grantedBy:'fixture',entitlements:{create:{domain:'LEARNERS',purpose:'DEMO',sensitivity:'INTERNAL'}}}});return {actor:principal.id,id:a.id};};
 const reader=['indicator:read','report:read'],author=await make('author',[...reader,'report:draft','report:approve','report:publish','report:export']),reviewer=await make('reviewer',[...reader,'report:approve','report:publish','report:export']),outside=await make('outside',[...reader,'report:export'],other.id);
 const risk=new RiskService(api),ws=new WorkspaceService(api,new GeographicIntelligenceService(api),new IntelligenceService(api,new AccessService(api)),new RiskPriorityService(risk),new RiskCaseService(risk),new InterventionGeographyService(risk),new InterventionService(risk),risk);
 const latest=await db.dataPublication.findFirstOrThrow({where:{synthetic:true},orderBy:{version:'desc'}});
 const q={rootId:school.id,periodId:period.id,domain:'LEARNERS',purpose:'DEMO'},input={...q,publicationVersion:latest.version,metric:'reported_enrolment',dimensions:'{}',title:'Synthetic enrolment report',template:'DETAILED_REGISTER'};
 const sources=await db.dataSource.findMany({where:{code:{startsWith:'DEMO-'},domains:{has:'LEARNERS'},sensitivity:'INTERNAL'},select:{id:true,refreshHours:true}});
 // Test-only explicit stale and fresh policy configuration. Never alter operational sources.
 await db.dataSource.updateMany({where:{id:{in:sources.map(s=>s.id)}},data:{refreshHours:1}});
 await assert.rejects(()=>ws.savedReportCreate(author.actor,author.id,input),e=>e.getStatus()===409);
 await db.dataSource.updateMany({where:{id:{in:sources.map(s=>s.id)}},data:{refreshHours:8760}});
 const create=()=>ws.savedReportCreate(author.actor,author.id,input),r=await create();
 assert.equal(r.state,'DRAFT');assert.ok((await ws.savedReports(author.actor,author.id,q)).items.some(i=>i.id===r.id));
 assert.equal((await ws.savedReportDetail(author.actor,author.id,r.id,q)).payload.rows.length,1);
 await assert.rejects(()=>ws.savedReportDetail(outside.actor,outside.id,r.id,{...q,rootId:other.id}),e=>e.getStatus()===404);
 const act=(who,id,version,action)=>ws.savedReportMutate(who.actor,who.id,id,{...q,expectedVersion:version,action,rationale:'Synthetic report review decision'});
 const download=(who,id,format)=>ws.savedReportDownload(who.actor,who.id,id,{...q,format});
 await assert.rejects(()=>download(author,r.id,'PDF'),e=>e.getStatus()===409);
 await act(author,r.id,0,'submit');await assert.rejects(()=>act(author,r.id,1,'approve'),e=>e.getStatus()===403);
 await act(reviewer,r.id,1,'reject');
 const successor=await ws.savedReportCreate(author.actor,author.id,{...input,predecessorId:r.id});assert.notEqual(successor.id,r.id);
 const d=await ws.savedReportDetail(author.actor,author.id,successor.id,q);assert.equal(d.revision,2);assert.equal(d.predecessorId,r.id);
 await assert.rejects(()=>ws.savedReportCreate(author.actor,author.id,{...input,predecessorId:r.id}),e=>e.getStatus()===409);
 await act(author,successor.id,0,'submit');await assert.rejects(()=>act(reviewer,successor.id,0,'approve'),e=>e.getStatus()===409);
 await act(reviewer,successor.id,1,'approve');await assert.rejects(()=>download(author,successor.id,'XLSX'),e=>e.getStatus()===409);
 await act(reviewer,successor.id,2,'publish');
 for(const format of ['PDF','XLSX','CSV']){const f=await download(author,successor.id,format),b=Buffer.from(f.base64,'base64');assert.equal(f.sha256,createHash('sha256').update(b).digest('hex'));assert.ok(b.length>100);assert.ok(f.filename.endsWith('.'+format.toLowerCase()));if(format==='PDF')assert.equal(b.subarray(0,8).toString(),'%PDF-1.4');if(format==='XLSX')assert.equal(b.readUInt32LE(0),0x04034b50);}
 await assert.rejects(()=>db.reportDocument.update({where:{id:successor.id},data:{title:'Tampered title'}}));
 await db.dataSource.updateMany({where:{id:{in:sources.map(s=>s.id)}},data:{refreshHours:1}});
 const stale=await ws.savedReportDetail(author.actor,author.id,successor.id,q);assert.equal(stale.payload,null);assert.equal(stale.canDownload,false);await assert.rejects(()=>download(author,successor.id,'PDF'),e=>e.getStatus()===409);
 for(const s of sources)await db.dataSource.update({where:{id:s.id},data:{refreshHours:s.refreshHours}});
 assert.equal(await db.auditEvent.count({where:{target:successor.id,action:'workspace.reports.download'}}),3);
 }finally{await api.$disconnect();await db.$disconnect()}});
