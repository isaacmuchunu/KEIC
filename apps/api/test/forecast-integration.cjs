const {randomUUID}=require('node:crypto');const test=require('node:test');const assert=require('node:assert/strict');const {PrismaClient}=require('@prisma/client');
const {WorkspaceService}=require('../dist/workspace');const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');const {IntelligenceService}=require('../dist/intelligence');const {AccessService}=require('../dist/auth');const {RiskService}=require('../dist/risk');const {RiskCaseService}=require('../dist/risk-cases');const {RiskPriorityService}=require('../dist/risk-priority');const {InterventionService}=require('../dist/interventions');const {InterventionGeographyService}=require('../dist/intervention-geography');const {IngestionService}=require('../dist/ingestion');const {PublicationService}=require('../dist/publication');const {years,cases}=require('../lib/synthetic/forecast.cjs');
const db=new PrismaClient();
test('E13 forecast actual published matched-term measures, exact scope and data gates',async()=>{try{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');assert.equal(process.env.KEIC_SYNTHETIC_FORECAST,'true');
 const author=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}}),reviewer=await db.principal.findUniqueOrThrow({where:{subject:'demo-e07-reviewer'}});
 const original=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}}),sub=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-KIKUYU'}});
 const a=await db.roleAssignment.findFirstOrThrow({where:{principalId:author.id,institutionId:original.id}}),r=await db.roleAssignment.findFirstOrThrow({where:{principalId:reviewer.id,institutionId:original.id}});
 const school=await db.institution.create({data:{code:'DEMO-SCHOOL-E13-FORECAST',name:'Synthetic forecast school',jurisdictionId:sub.id,level:'PRIMARY'}}),from=new Date('2015-01-01T00:00:00Z');
 await db.institutionJurisdictionMembership.create({data:{institutionId:school.id,jurisdictionId:sub.id,authorityScheme:'DEMO',sourceRef:'Synthetic forecast fixture',validFrom:from}});
 await db.institutionLevel.create({data:{institutionId:school.id,level:'PRIMARY',validFrom:from}});
 const perm=await db.permission.upsert({where:{code:'forecast:read'},create:{code:'forecast:read',description:'Synthetic forecast read'},update:{}});
 await db.rolePermission.upsert({where:{roleId_permissionId:{roleId:a.roleId,permissionId:perm.id}},create:{roleId:a.roleId,permissionId:perm.id},update:{}});
 const make=async(principal,assignment)=>db.roleAssignment.create({data:{principalId:principal.id,organisationId:assignment.organisationId,roleId:assignment.roleId,institutionId:school.id,authorityScheme:'DEMO',validFrom:from,grantedBy:'fixture',entitlements:{create:cases.map(c=>({domain:c.domain,purpose:'DEMO',sensitivity:'INTERNAL'}))}}});
 const grant=await make(author,a);await make(reviewer,r);
 const curriculum=await db.curriculumVersion.create({data:{code:'DEMO-E13-FORECAST-CURRICULUM',name:'Synthetic forecast reference',sourceRef:'fixture',validFrom:from}});
 await db.gradeReference.create({data:{curriculumId:curriculum.id,code:'G2',level:'PRIMARY',sequence:2}});
 const periods=[];for(const year of years)periods.push(await db.academicPeriod.create({data:{code:'DEMO-E13-FORECAST-T1-'+year,year,term:1,startsAt:new Date(year+'-01-01T00:00:00Z'),endsAt:new Date(year+'-02-01T00:00:00Z'),curriculumId:curriculum.id}}));
 const access=new AccessService(db),ingest=new IngestionService(db,access),publish=new PublicationService(db,access),risk=new RiskService(db),ws=new WorkspaceService(db,new GeographicIntelligenceService(db),new IntelligenceService(db,access),new RiskPriorityService(risk),new RiskCaseService(risk),new InterventionGeographyService(risk),new InterventionService(risk),risk);
 let latest;const before=await db.riskCase.count();
 for(const c of cases){
 const source=await db.dataSource.create({data:{code:'DEMO-E13-FORECAST-'+c.kind,name:'Synthetic forecast '+c.kind,ownerRef:'fixture',sensitivity:'INTERNAL',allowedPurposes:['DEMO'],domains:[c.domain],usageTerms:'Synthetic only',enabled:true,refreshHours:24}});
 const props=Object.fromEntries(Object.entries(c.payload(0)).map(([k,v])=>[k,{type:typeof v==='number'?'integer':'string'}]));
 const contract=await db.sourceContract.create({data:{sourceId:source.id,version:1,schema:{kinds:[c.kind],payloadSchemas:{[c.kind]:{additionalProperties:false,required:Object.keys(props),properties:props}}},fieldClassification:{},precedence:1,approvedBy:'fixture',validFrom:new Date('2026-01-01')}});
 const q={domain:c.domain,purpose:'DEMO'},rows=periods.map((p,i)=>({institutionId:school.id,periodId:p.id,kind:c.kind,observedAt:p.year+'-01-15T00:00:00Z',payload:c.payload(i)}));
 const b=await ingest.create(author.id,{...q,sourceId:source.id,contractId:contract.id,idempotencyKey:'e13-forecast-'+c.kind,rows});
 assert.equal((await ingest.validate(author.id,q,b.id)).state,'VALIDATED');await publish.approve(reviewer.id,b.id,q);latest=await publish.publish(reviewer.id,b.id,q);
 }
 const q=c=>({rootId:school.id,periodId:periods.at(-1).id,domain:c.domain,purpose:'DEMO',publicationVersion:latest.version,metric:c.metric,dimensions:JSON.stringify(c.dimensions),measure:c.measure,historyYears:12});
 for(const c of cases){const result=await ws.forecast(author.id,grant.id,q(c));assert.equal(result.status,'EXPLORATORY_PROJECTION');assert.equal(result.projection.estimate,c.expected);assert.equal(result.projection.year,2027);assert.equal(result.observations.length,12);assert.equal(result.reportingInstitutions,1);assert.equal(result.holdout.mae,0);assert.equal(result.validationMode,'RETROSPECTIVE_LATEST_PUBLICATION_NOT_POINT_IN_TIME');assert.equal(result.operationalAction,false);assert.match(result.lineageDigest,/^[a-f0-9]{64}$/);}
 const base=q(cases[0]);
 const reviewerGrant=await db.roleAssignment.findFirstOrThrow({where:{principalId:reviewer.id,institutionId:school.id}});
 for(const [role,codes] of [[a.roleId,['model:read','model:draft','model:review','forecast:read']],[r.roleId,['model:read','model:review','model:suspend','model:monitor','forecast:read','indicator:read']]])for(const code of codes){const p=await db.permission.upsert({where:{code},create:{code,description:code},update:{}});await db.rolePermission.upsert({where:{roleId_permissionId:{roleId:role,permissionId:p.id}},create:{roleId:role,permissionId:p.id},update:{}});}
 const evaluated=await ws.forecast(author.id,grant.id,base),input={...base,title:'Synthetic forecast evaluation',requestId:randomUUID(),evidenceDigest:evaluated.evidenceDigest};
 await assert.rejects(()=>ws.modelCreate(author.id,grant.id,{...input,evidenceDigest:'0'.repeat(64)}),e=>e.getStatus()===409);
 const model=await ws.modelCreate(author.id,grant.id,input);assert.equal(model.state,'DRAFT');assert.equal((await ws.modelCreate(author.id,grant.id,input)).id,model.id);
 const act=(who,g,version,action)=>ws.modelDecide(who.id,g.id,model.id,{...base,expectedVersion:version,action,rationale:'Independent synthetic evidence review'});
 await act(author,grant,0,'submit');await assert.rejects(()=>act(author,grant,1,'approve'),e=>e.getStatus()===403);
 await act(reviewer,reviewerGrant,1,'approve');assert.equal((await ws.modelDetail(reviewer.id,reviewerGrant.id,model.id,base)).status,'BASELINE_GATE_PASSED');
 await assert.rejects(()=>ws.modelMonitor(author.id,grant.id,{...base,evaluationIds:[model.id]}),e=>e.getStatus()===404);
 await assert.rejects(()=>ws.modelMonitor(reviewer.id,reviewerGrant.id,{...base,evaluationIds:[model.id,randomUUID()]}),e=>e.getStatus()===404);
 const checked=await ws.modelMonitor(reviewer.id,reviewerGrant.id,{...base,evaluationIds:[model.id]});assert.equal(checked.checks[0].status,'BASELINE_GATE_PASSED');assert.equal(checked.operationalAction,false);
 await assert.rejects(()=>db.modelMonitoringCheck.update({where:{id:checked.checks[0].id},data:{status:'SUSPENDED'}}));
 assert.equal((await ws.modelDetail(reviewer.id,reviewerGrant.id,model.id,base)).monitoring.length,1);
 const source=await db.dataSource.findUniqueOrThrow({where:{code:'DEMO-E13-FORECAST-ENROLMENT'}});await db.dataSource.update({where:{id:source.id},data:{enabled:false}});
 const invalid=await ws.modelMonitor(reviewer.id,reviewerGrant.id,{...base,evaluationIds:[model.id]});assert.equal(invalid.checks[0].status,'REVALIDATION_REQUIRED');assert.equal((await db.modelEvaluation.findUniqueOrThrow({where:{id:model.id}})).state,'APPROVED');
 await db.dataSource.update({where:{id:source.id},data:{enabled:true}});
 await act(reviewer,reviewerGrant,2,'suspend');assert.equal((await ws.modelDetail(reviewer.id,reviewerGrant.id,model.id,base)).state,'SUSPENDED');
 assert.equal((await ws.modelMonitor(reviewer.id,reviewerGrant.id,{...base,evaluationIds:[model.id]})).checks[0].status,'SUSPENDED');
 await assert.rejects(()=>db.modelEvaluation.update({where:{id:model.id},data:{title:'Tampered'}}));
 await assert.rejects(()=>ws.forecast(author.id,grant.id,{...base,rootId:original.id}),e=>e.getStatus()===404);
 await assert.rejects(()=>ws.forecast(author.id,a.id,base),e=>e.getStatus()===404);
 await assert.rejects(()=>ws.forecast(author.id,grant.id,{...base,publicationVersion:latest.version-1}),e=>e.getStatus()===409);
 assert.equal((await ws.forecast(author.id,grant.id,{...base,historyYears:13})).reason,'INCOMPLETE_OR_INCOMPATIBLE_MATCHED_TERMS');
 assert.equal((await ws.forecast(author.id,grant.id,{...base,periodId:periods[10].id})).reason,'ANCHOR_NOT_LATEST_COMPLETED_MATCHED_TERM');
 assert.equal((await ws.forecast(author.id,grant.id,{...base,dimensions:'{"gradeCode":"G2","sexCode":"M"}'})).reason,'MISSING_OR_PARTIAL_PERIOD');
 assert.equal(await db.riskCase.count(),before);
 }finally{await db.$disconnect()}});
