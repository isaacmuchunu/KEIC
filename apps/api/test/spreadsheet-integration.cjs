const test=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{createHash,randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client');
const {WorkspaceService}=require('../dist/workspace');const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');const {IntelligenceService}=require('../dist/intelligence');const {AccessService}=require('../dist/auth');const {RiskService}=require('../dist/risk');const {RiskCaseService}=require('../dist/risk-cases');const {RiskPriorityService}=require('../dist/risk-priority');const {InterventionService}=require('../dist/interventions');const {InterventionGeographyService}=require('../dist/intervention-geography');const {IngestionService}=require('../dist/ingestion');
const db=new PrismaClient();
test('E14 real CSV/XLSX parser to governed SNE publication; source authority, provenance and scope',async()=>{try{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');assert.ok(process.env.KEIC_ANALYTICS_URL);
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}}),other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-002'}}),period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}}),source=await db.dataSource.findUniqueOrThrow({where:{code:'DEMO-HOI-RETURN'}}),contract=await db.sourceContract.findFirstOrThrow({where:{sourceId:source.id}});
 const author=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}}),reviewer=await db.principal.findUniqueOrThrow({where:{subject:'demo-e07-reviewer'}});
 const a=await db.roleAssignment.findFirstOrThrow({where:{principalId:author.id,institutionId:school.id}}),r=await db.roleAssignment.findFirstOrThrow({where:{principalId:reviewer.id,institutionId:school.id}});
 await db.institutionLevel.create({data:{institutionId:school.id,level:'SNE',validFrom:new Date('2026-01-01')}});
 const risk=new RiskService(db),access=new AccessService(db),ws=new WorkspaceService(db,new GeographicIntelligenceService(db),new IntelligenceService(db,access),new RiskPriorityService(risk),new RiskCaseService(risk),new InterventionGeographyService(risk),new InterventionService(risk),risk);
 const q={rootId:school.id,periodId:period.id,domain:'LEARNERS',purpose:'DEMO'};
 const bytes=Buffer.from('institutionCode,observedAt,level,gradeCode,sexCode,count\r\n'+school.code+',2026-02-01T00:00:00Z,SNE,SNE_FOUNDATION,F,12\r\n'+school.code+',2026-02-01T00:00:00Z,SNE,SNE_FOUNDATION,UNKNOWN,0\r\n');
 const input={...q,sourceId:source.id,contractId:contract.id,template:'ENROLMENT',fileFormat:'CSV',contentBase64:bytes.toString('base64'),idempotencyKey:randomUUID()};
 assert.equal((await ws.dataRegister(author.id,a.id,q)).sources.find(s=>s.id===source.id).canSubmit,true);
 await assert.rejects(()=>ws.dataFile(author.id,a.id,{...input,rootId:other.id}),e=>e.getStatus()===404);
 await assert.rejects(()=>ws.dataFile(author.id,a.id,{...input,contentBase64:Buffer.from(bytes.toString().replace(school.code,other.code)).toString('base64')}),e=>e.getStatus()===404);
 await assert.rejects(()=>new IngestionService(db,access).create(author.id,{sourceId:source.id,contractId:contract.id,domain:'LEARNERS',purpose:'DEMO',idempotencyKey:randomUUID(),rows:[{institutionId:school.id,periodId:period.id,kind:'ENROLMENT',observedAt:'2026-02-01T00:00:00Z',payload:{level:'SNE',gradeCode:'SNE_FOUNDATION',sexCode:'F',count:12}}]}),e=>e.getStatus()===403);
 const csv=await ws.dataFile(author.id,a.id,input);assert.equal(csv.state,'RECEIVED');assert.equal((await ws.dataFile(author.id,a.id,input)).id,csv.id);
 const detail=await ws.dataDetail(author.id,a.id,csv.id,q);assert.equal(detail.upload.sha256,createHash('sha256').update(bytes).digest('hex'));
 const xbytes=readFileSync(process.env.KEIC_TEST_XLSX),xlsx=await ws.dataFile(author.id,a.id,{...input,fileFormat:'XLSX',contentBase64:xbytes.toString('base64'),idempotencyKey:randomUUID()});
 for(const batch of [csv,xlsx]){await ws.dataAction(author.id,a.id,batch.id,{...q,action:'validate'});assert.equal((await ws.dataDetail(author.id,a.id,batch.id,q)).state,'VALIDATED');await ws.dataAction(reviewer.id,r.id,batch.id,{...q,action:'approve'});await ws.dataAction(reviewer.id,r.id,batch.id,{...q,action:'publish'});}
 await db.dataSource.update({where:{id:source.id},data:{refreshHours:8760}});
 for(const [roleId,codes] of [[a.roleId,['report:read','report:draft','report:export']],[r.roleId,['indicator:read','report:read','report:approve','report:publish']]])for(const code of codes){const p=await db.permission.upsert({where:{code},create:{code,description:code},update:{}});await db.rolePermission.upsert({where:{roleId_permissionId:{roleId,permissionId:p.id}},create:{roleId,permissionId:p.id},update:{}});}
 const latest=await db.dataPublication.findFirstOrThrow({orderBy:{version:'desc'}});
 const report=await ws.report(author.id,a.id,{...q,publicationVersion:latest.version,metric:'reported_enrolment',dimensions:'{"level":"SNE","gradeCode":"SNE_FOUNDATION"}'});
 assert.equal(report.total.value,'20.000000');assert.equal(report.total.status,'AVAILABLE');
 const inputReport={...q,publicationVersion:latest.version,metric:'reported_enrolment',dimensions:'{"level":"SNE","gradeCode":"SNE_FOUNDATION"}',template:'ENROLMENT_PROFILE',title:'Synthetic foundation enrolment profile'};
 const saved=await ws.savedReportCreate(author.id,a.id,inputReport);const profile=await ws.savedReportDetail(author.id,a.id,saved.id,q);assert.deepEqual(profile.payload.rows.map(x=>x.value),['8.000000','12.000000','0.000000']);
 await assert.rejects(()=>ws.savedReportCreate(author.id,a.id,{...inputReport,dimensions:'{"level":"SNE"}'}),e=>[409,503].includes(e.getStatus()));
 await ws.savedReportMutate(author.id,a.id,saved.id,{...q,action:'submit',expectedVersion:0,rationale:'Synthetic independent review'});await ws.savedReportMutate(reviewer.id,r.id,saved.id,{...q,action:'approve',expectedVersion:1,rationale:'Synthetic profile verified'});await ws.savedReportMutate(reviewer.id,r.id,saved.id,{...q,action:'publish',expectedVersion:2,rationale:'Synthetic profile publication'});
 const download=await ws.savedReportDownload(author.id,a.id,saved.id,{...q,format:'XLSX'});assert.equal(Buffer.from(download.base64,'base64').readUInt32LE(0),0x04034b50);
 }finally{await db.$disconnect()}});
