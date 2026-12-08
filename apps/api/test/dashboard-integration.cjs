const test=require('node:test');const assert=require('node:assert/strict');const {PrismaClient}=require('@prisma/client');
const {GeographicIntelligenceService}=require('../dist/geographic-intelligence');const {DashboardService}=require('../dist/dashboard');
const db=new PrismaClient();
test('E09 multi-domain dashboard, eligibility, scoped trends and benchmark',async()=>{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');
 try{
 const root=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-KE'}}),sub=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-KIKUYU'}});
 const period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}});
 const pub=await db.dataPublication.findFirstOrThrow({orderBy:{version:'desc'}});
 const actor=await db.principal.findUniqueOrThrow({where:{subject:'demo-e09-national'}});
 const local=await db.principal.findUniqueOrThrow({where:{subject:'demo-e09-county'}});
 const assignment=await db.roleAssignment.findFirstOrThrow({where:{principalId:actor.id}});
 const geo=new GeographicIntelligenceService(db),dash=new DashboardService(db,geo);
 const q={rootId:root.id,periodId:period.id,purpose:'DEMO',publicationVersion:pub.version,groupBy:'COUNTY'};
 const layers=[{domain:'LEARNERS',metric:'reported_enrolment'},{domain:'WORKFORCE',metric:'teacher_coverage',dimensions:JSON.stringify({staffCategory:'ALL',measureUnit:'HEADCOUNT'})}];
 await assert.rejects(()=>dash.overview(actor.id,{...q,layers}),e=>e.getStatus()===404);
 await db.domainEntitlement.create({data:{assignmentId:assignment.id,domain:'WORKFORCE',purpose:'DEMO',sensitivity:'INTERNAL'}});
 const overview=await dash.overview(actor.id,{...q,layers});
 assert.equal(overview.kpis.length,2);assert.equal(overview.kpis[0].statistics.value,'225.000000');assert.equal(overview.kpis[1].statistics.value,'75.000000');assert.equal(overview.prioritySignals.status,'NOT_IMPLEMENTED_E10');
 await assert.rejects(()=>dash.overview(local.id,{...q,layers:[layers[0]]}),e=>e.getStatus()===404);
 const eligible=await geo.evaluate(actor.id,{...q,domain:'LEARNERS',metric:'reported_enrolment',dimensions:'{"gradeCode":"G7"}'});
 assert.equal(eligible.eligibility.registeredInstitutionCount,2);assert.equal(eligible.eligibility.eligibleInstitutionCount,1);assert.equal(eligible.total.value,'20.000000');
 const t=await dash.trend(actor.id,{...q,domain:'LEARNERS',metric:'reported_enrolment',points:[{periodId:period.id,publicationVersion:1},{periodId:period.id,publicationVersion:2}]});
 assert.deepEqual(t.points.map(p=>p.statistics.value),['40.000000','45.000000','225.000000']);
 const peers=await dash.benchmark(actor.id,{...q,rootId:sub.id,groupBy:'INSTITUTION',domain:'LEARNERS',metric:'reported_enrolment'});
 assert.equal(peers.status,'INSUFFICIENT_PEERS');
 }finally{await db.$disconnect();}
});
