const test=require('node:test');const assert=require('node:assert/strict');const {PrismaClient}=require('@prisma/client');
const {WorkspaceService}=require('../dist/workspace');const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');const {IntelligenceService}=require('../dist/intelligence');const {AccessService}=require('../dist/auth');const {RiskService}=require('../dist/risk');const {RiskCaseService}=require('../dist/risk-cases');const {RiskPriorityService}=require('../dist/risk-priority');const {InterventionService}=require('../dist/interventions');const {InterventionGeographyService}=require('../dist/intervention-geography');
const db=new PrismaClient();
test('assignment-bound case access after risk lifecycle fixtures',async()=>{try{
 const root=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-KE'}}),sub=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-KIKUYU'}}),school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}});
 const national=await db.principal.findUniqueOrThrow({where:{subject:'demo-e09-national'}}),hoi=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}}),scde=await db.principal.findUniqueOrThrow({where:{subject:'demo-e12-scde'}});
 const n=await db.roleAssignment.findFirstOrThrow({where:{principalId:national.id,jurisdictionId:root.id}}),a=await db.roleAssignment.findFirstOrThrow({where:{principalId:scde.id,jurisdictionId:sub.id}});
 const risk=new RiskService(db),service=new WorkspaceService(db,new GeographicIntelligenceService(db),new IntelligenceService(db,new AccessService(db)),new RiskPriorityService(risk),new RiskCaseService(risk),new InterventionGeographyService(risk),new InterventionService(risk),risk);
 const pub=await db.dataPublication.findFirstOrThrow({orderBy:{version:'desc'}});
 const sq={publicationVersion:pub.version,purpose:'DEMO'};
 const riskCase=await db.riskCase.findFirstOrThrow({where:{institutionId:school.id,rule:{domain:'WORKFORCE'}}});
 const riskQ={...sq,domain:'WORKFORCE',periodId:riskCase.periodId};
 const nationalRisk=await service.caseDetail(national.id,n.id,riskCase.id,{...riskQ,rootId:root.id});
 assert.equal(nationalRisk.readOnly,true);assert.equal(nationalRisk.actions.length,0);assert.ok(nationalRisk.evidence.length>0);
 await assert.rejects(()=>service.caseAction(national.id,n.id,riskCase.id,{...riskQ,rootId:root.id,action:'verify',expectedVersion:riskCase.version,rationale:'Synthetic unauthorized change'}),e=>e.getStatus()===404);
 await assert.rejects(()=>service.caseDetail(scde.id,a.id,riskCase.id,{...riskQ,rootId:sub.id}),e=>e.getStatus()===404);
 const direct=await db.roleAssignment.findFirstOrThrow({where:{principalId:hoi.id,institutionId:school.id}});
 const directRisk=await service.caseDetail(hoi.id,direct.id,riskCase.id,{...riskQ,rootId:school.id});
 assert.equal(directRisk.readOnly,false);assert.equal(directRisk.case.version,riskCase.version);
 await assert.rejects(()=>service.caseAction(hoi.id,direct.id,riskCase.id,{...riskQ,rootId:school.id,action:'assign',expectedVersion:Math.max(0,riskCase.version-1),rationale:'Synthetic stale change',ownerId:hoi.id,dueAt:new Date(Date.now()+86400000).toISOString()}),e=>e.getStatus()===409);

 assert.equal((await db.riskCase.findUniqueOrThrow({where:{id:riskCase.id}})).version,riskCase.version);
 }finally{await db.$disconnect();}});
