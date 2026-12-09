const test=require('node:test'),assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');const {PrismaClient}=require('@prisma/client');
const {WorkspaceService}=require('../dist/workspace');const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');const {IntelligenceService}=require('../dist/intelligence');const {AccessService}=require('../dist/auth');const {RiskService}=require('../dist/risk');const {RiskCaseService}=require('../dist/risk-cases');const {RiskPriorityService}=require('../dist/risk-priority');const {InterventionService}=require('../dist/interventions');const {InterventionGeographyService}=require('../dist/intervention-geography');const {IngestionService}=require('../dist/ingestion');const {PublicationService}=require('../dist/publication');const {cases,assumptions}=require('../lib/synthetic/scenarios.cjs');
const db=new PrismaClient();const api=require('../lib/synthetic/api-client.cjs')();
test('scenario uses shared published school baseline, enforces geography and independent advisory review',async()=>{try{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');assert.equal(process.env.KEIC_SYNTHETIC_SCENARIOS,'true');
 const author=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}}),reviewer=await db.principal.findUniqueOrThrow({where:{subject:'demo-e07-reviewer'}}),original=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}});
 const a=await db.roleAssignment.findFirstOrThrow({where:{principalId:author.id,institutionId:original.id}}),r=await db.roleAssignment.findFirstOrThrow({where:{principalId:reviewer.id,institutionId:original.id}});
 const county=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-COUNTY-22'}}),outside=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-COUNTY-47'}});
 const from=new Date('2026-01-01T00:00:00Z'),period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}});
 const sub=await db.jurisdiction.create({data:{code:'DEMO-SCENARIO-SUB',name:'Synthetic scenario subcounty',tier:'SUBCOUNTY',parentId:county.id}});
 await db.jurisdictionRelationship.create({data:{parentId:county.id,childId:sub.id,authorityScheme:'DEMO',validFrom:from,sourceRef:'Synthetic fixture'}});
 const schools=[];for(let i=0;i<2;i++){const s=await db.institution.create({data:{code:'DEMO-SCENARIO-SCHOOL-'+i,name:'Synthetic scenario school '+i,jurisdictionId:sub.id,level:'PRIMARY'}});schools.push(s);
 await db.institutionJurisdictionMembership.create({data:{institutionId:s.id,jurisdictionId:sub.id,authorityScheme:'DEMO',sourceRef:'Synthetic fixture',validFrom:from}});await db.institutionLevel.create({data:{institutionId:s.id,level:'PRIMARY',validFrom:from}});
 for(const [principal,assignment] of [[author,a],[reviewer,r]])await db.roleAssignment.create({data:{principalId:principal.id,organisationId:assignment.organisationId,roleId:assignment.roleId,institutionId:s.id,authorityScheme:'DEMO',validFrom:from,grantedBy:'fixture',entitlements:{create:cases.map(c=>({domain:c.domain,purpose:'DEMO',sensitivity:'INTERNAL'}))}}});}
 const createGrant=async(label,principal,jurisdictionId,codes)=>{const role=await db.accessRole.create({data:{organisationId:a.organisationId,code:'DEMO-SCENARIO-'+label,name:'Synthetic scenario '+label}});
 for(const code of codes){const p=await db.permission.upsert({where:{code},create:{code,description:code},update:{}});await db.rolePermission.create({data:{roleId:role.id,permissionId:p.id}});}
 return db.roleAssignment.create({data:{principalId:principal.id,organisationId:a.organisationId,roleId:role.id,jurisdictionId,authorityScheme:'DEMO',validFrom:from,grantedBy:'fixture',entitlements:{create:cases.map(c=>({domain:c.domain,purpose:'DEMO',sensitivity:'INTERNAL'}))}}});};
 const p=['indicator:geographic:read','scenario:read','scenario:institution:read','scenario:draft','scenario:review','scenario:optimise'],grant=await createGrant('AUTHOR',author,county.id,p),review=await createGrant('REVIEWER',reviewer,sub.id,p),wrong=await createGrant('OUTSIDE',reviewer,outside.id,p),narrow=await createGrant('AGGREGATE',author,county.id,p.filter(x=>x!=='scenario:institution:read'));
 const access=new AccessService(api),ingest=new IngestionService(api,access),pub=new PublicationService(api,access),risk=new RiskService(api),ws=new WorkspaceService(api,new GeographicIntelligenceService(api),new IntelligenceService(api,access),new RiskPriorityService(risk),new RiskCaseService(risk),new InterventionGeographyService(risk),new InterventionService(risk),risk);
 let latest;const sources=[];
 for(const c of cases){const source=await db.dataSource.create({data:{code:'DEMO-SCENARIO-'+c.kind,name:'Synthetic scenario '+c.kind,ownerRef:'fixture',sensitivity:'INTERNAL',allowedPurposes:['DEMO'],domains:[c.domain],usageTerms:'Synthetic only',enabled:true,refreshHours:8760}});sources.push(source);
 const props=Object.fromEntries(Object.entries(c.payload(0)).map(([k,v])=>[k,{type:typeof v==='number'?'integer':'string'}]));
 const contract=await db.sourceContract.create({data:{sourceId:source.id,version:1,schema:{kinds:[c.kind],payloadSchemas:{[c.kind]:{additionalProperties:false,required:Object.keys(props),properties:props}}},fieldClassification:{},precedence:1,approvedBy:'fixture',validFrom:from}});
 const q={domain:c.domain,purpose:'DEMO'},rows=schools.map((s,i)=>({institutionId:s.id,periodId:period.id,kind:c.kind,observedAt:'2026-02-01T00:00:00Z',payload:c.payload(i)}));
 const b=await ingest.create(author.id,{...q,sourceId:source.id,contractId:contract.id,idempotencyKey:'e13-scenario-'+c.kind,rows});assert.equal((await ingest.validate(author.id,q,b.id)).state,'VALIDATED');await pub.approve(reviewer.id,b.id,q);latest=await pub.publish(reviewer.id,b.id,q);}
 const q=c=>({rootId:sub.id,periodId:period.id,domain:c.domain,purpose:'DEMO',publicationVersion:latest.version,metric:c.metric,dimensions:JSON.stringify(c.dimensions),mode:c.mode});
 for(const c of cases){const b=await ws.scenarioBaseline(author.id,grant.id,q(c));assert.equal(b.baseline.schools.length,2);assert.deepEqual(b.baseline.schools.map(x=>x.id),schools.map(x=>x.id));assert.match(b.baselineDigest,/^[a-f0-9]{64}$/);}
 const base=q(cases[1]),baseline=await ws.scenarioBaseline(author.id,grant.id,base);
 await assert.rejects(()=>ws.scenarioBaseline(reviewer.id,wrong.id,base),e=>e.getStatus()===404);
 await assert.rejects(()=>ws.scenarioBaseline(author.id,narrow.id,base),e=>e.getStatus()===404);
 await assert.rejects(()=>ws.scenarioBaseline(reviewer.id,review.id,{...base,rootId:county.id}),e=>e.getStatus()===404);
 await assert.rejects(()=>ws.scenarioBaseline(author.id,grant.id,{...base,publicationVersion:latest.version-1}),e=>e.getStatus()===409);
 const request={...base,title:'Synthetic staffing alternatives',baselineDigest:baseline.baselineDigest,requestId:randomUUID(),assumptions:assumptions(schools[0].id,schools[1].id)};
 const policy={...base,baselineDigest:baseline.baselineDigest,budgetKes:1000,maxAddedUnits:2,maxTransferredUnits:10,growthBps:0,growthStressBps:1000,costStressBps:2000,unitCostKes:300,transferCostKes:100};
 const opt=await ws.optimise(author.id,grant.id,policy);assert.equal(opt.status,'PROPOSAL');assert.equal(opt.result.alternatives[1].stress.feasible,true);
 await assert.rejects(()=>ws.saveOptimisation(author.id,grant.id,{...policy,title:'Optimised synthetic plan',requestId:randomUUID(),proposalDigest:'0'.repeat(64)}),e=>e.getStatus()===409);
 const generatedRequest={...policy,title:'Optimised synthetic plan',requestId:randomUUID(),proposalDigest:opt.proposalDigest};
 const generated=await ws.saveOptimisation(author.id,grant.id,generatedRequest);assert.equal(generated.state,'DRAFT');
 assert.equal((await ws.saveOptimisation(author.id,grant.id,generatedRequest)).id,generated.id);
 const generatedDetail=await ws.scenarioDetail(reviewer.id,review.id,generated.id,base);assert.equal(generatedDetail.content.optimisation.proposalDigest,opt.proposalDigest);assert.equal(generatedDetail.content.optimisation.policy.maxTransferredUnits,10);
 await assert.rejects(()=>ws.scenarioCreate(author.id,grant.id,{...request,requestId:generatedRequest.requestId,title:generatedRequest.title,assumptions:opt.assumptions}),e=>e.getStatus()===409);
 const before=await db.factRevision.count(),riskCount=await db.riskCase.count();
 const noInvestment={name:'No investment',enrolmentGrowthBps:500,staffGrowthBps:0,facilityGrowthBps:0,staffBudgetKes:0,facilityBudgetKes:0,maxHires:0,maxTransfers:0,maxSeats:0,hireCostKes:300,transferCostKes:100,seatCostKes:20};
 const portfolio={...q(cases[0]),gradeCode:'G2',sexCode:'F',staffCategory:'ALL',facilityCategory:'CLASSROOM',years:2,budgetKes:1500,growthStressBps:1000,costStressBps:2000,alternatives:[noInvestment,{...noInvestment,name:'Balanced investment',staffBudgetKes:1000,facilityBudgetKes:500,maxHires:2,maxTransfers:10,maxSeats:20}]};
 const policyResult=await ws.policySimulation(author.id,grant.id,portfolio);
 assert.equal(policyResult.baseline.enrolment,250);assert.equal(policyResult.operationalAction,false);assert.equal(policyResult.alternatives[1].stress.feasible,true);assert.match(policyResult.resultDigest,/^[a-f0-9]{64}$/);
 await assert.rejects(()=>ws.policySimulation(author.id,narrow.id,portfolio),e=>e.getStatus()===404);
 await assert.rejects(()=>ws.policySimulation(reviewer.id,wrong.id,portfolio),e=>e.getStatus()===404);
 await assert.rejects(()=>ws.policySimulation(author.id,grant.id,{...portfolio,expectedBaselineDigest:'0'.repeat(64)}),e=>e.getStatus()===409);
 await assert.rejects(()=>ws.policySimulation(author.id,grant.id,{...portfolio,budgetKes:1499}),e=>e.getStatus()===400);
 await assert.rejects(()=>ws.policySimulation(author.id,grant.id,{...portfolio,publicationVersion:latest.version-1}),e=>e.getStatus()===409);
 await assert.rejects(()=>ws.policySimulation(author.id,grant.id,{...portfolio,sexCode:'M'}),e=>e.getStatus()===409);
 assert.equal((await ws.policySimulation(author.id,grant.id,{...portfolio,expectedBaselineDigest:policyResult.baselineDigest})).resultDigest,policyResult.resultDigest);

 await assert.rejects(()=>ws.scenarioCreate(author.id,grant.id,{...request,baselineDigest:'0'.repeat(64)}),e=>e.getStatus()===409);
 const x=await ws.scenarioCreate(author.id,grant.id,request);assert.equal(x.state,'DRAFT');assert.equal((await ws.scenarioCreate(author.id,grant.id,request)).id,x.id);
 await assert.rejects(()=>ws.scenarioCreate(author.id,grant.id,{...request,title:'Different assumptions'}),e=>e.getStatus()===409);
 const detail=await ws.scenarioDetail(author.id,grant.id,x.id,base);assert.equal(detail.content.result.alternatives[0].normal.deficit,5);assert.equal(detail.content.result.alternatives[1].normal.feasible,false);
 const act=(who,g,id,version,action)=>ws.scenarioDecide(who.id,g.id,id,{...base,expectedVersion:version,action,rationale:'Synthetic planning review only'});
 await act(author,grant,generated.id,0,'submit');await act(reviewer,review,generated.id,1,'approve');
 await act(author,grant,x.id,0,'submit');await assert.rejects(()=>act(author,grant,x.id,1,'approve'),e=>e.getStatus()===403);
 await assert.rejects(()=>act(reviewer,review,x.id,0,'approve'),e=>e.getStatus()===409);
 await act(reviewer,review,x.id,1,'approve');
 const approved=await ws.scenarioDetail(reviewer.id,review.id,x.id,base);assert.equal(approved.state,'APPROVED');assert.equal(approved.operationalAction,false);assert.equal(approved.events.length,2);
 const rejected=await ws.scenarioCreate(author.id,grant.id,{...request,requestId:randomUUID(),assumptions:{...request.assumptions,budgetKes:0}});await act(author,grant,rejected.id,0,'submit');await assert.rejects(()=>act(reviewer,review,rejected.id,1,'approve'),e=>e.getStatus()===409);await act(reviewer,review,rejected.id,1,'reject');
 await assert.rejects(()=>db.scenarioRun.update({where:{id:x.id},data:{title:'Tampered'}}));
 await db.dataSource.update({where:{id:sources[1].id},data:{refreshHours:1}});assert.equal((await ws.scenarioDetail(author.id,grant.id,x.id,base)).content,null);
 assert.equal(await db.factRevision.count(),before);assert.equal(await db.riskCase.count(),riskCount);
 }finally{await api.$disconnect();await db.$disconnect()}});
