const {test}=require('node:test');const assert=require('node:assert/strict');
const {schoolGenome}=require('../dist/domain/schoolgenome');
const school={id:'s',name:'Synthetic school',code:'DEMO-SCHOOL'};
const domains=['LEARNERS','WORKFORCE','LEARNING','INFRASTRUCTURE','ICT'];
let seq=0;
const fact=(kind,payload,year=2026,month='02')=>({id:'f'+(++seq),logicalKey:'k'+seq,institutionId:'s',sourceCode:'DEMO-SOURCE',observedAt:new Date(year+'-'+month+'-01T00:00:00Z'),kind,payload});
const period=(id,year,term,facts,levels=['PRIMARY','JUNIOR','SENIOR'])=>({id,code:'DEMO-'+id,year,term,curriculumId:'demo-curriculum',startsAt:year+'-'+(term===1?'01':'05')+'-01T00:00:00.000Z',endsAt:year+'-'+(term===1?'04':'08')+'-01T00:00:00.000Z',levels,facts});
const attendance=(v,y,m)=>fact('ATTENDANCE',{gradeCode:'G1',attendedDays:v,expectedDays:100},y,m);
const find=(r,label,dims={})=>r.series.find(s=>s.label===label&&Object.entries(dims).every(([k,v])=>s.dimensions[k]===v));
test('longitudinal twin uses same-term exact cohort comparison and preserves gaps and explicit zeros',()=>{
 const a=period('a',2025,1,[attendance(80,2025)]),b=period('b',2025,2,[]),c=period('c',2026,1,[attendance(90,2026),...['M','F','UNKNOWN'].map((sexCode,i)=>fact('ENROLMENT',{level:'PRIMARY',gradeCode:'G1',sexCode,count:[10,12,0][i]}))]);
 const r=schoolGenome(school,[c,a,b],['LEARNERS']);
 assert.deepEqual(r.periods.map(p=>p.id),['a','b','c']);
 const s=find(r,'Attendance rate',{gradeCode:'G1'});assert.deepEqual(s.points.map(p=>p.value),['80.000000',null,'90.000000']);assert.deepEqual(s.matchedTermChange,{baselinePeriodId:'a',value:'10.000000',unit:'percentage_points'});
 assert.equal(find(r,'Sex not reported',{gradeCode:'G1'}).points[2].value,'0.000000');
 assert.equal(find(r,'Reported enrolment',{gradeCode:'G2'}).points[2].value,null);
 assert.equal(r.lineageDigest,schoolGenome(school,[a,b,{...c,facts:[...c.facts].reverse()}],['LEARNERS']).lineageDigest);
});
test('all five domains, pathway resource separation, and inclusion resource profiles without learner-support disclosure',()=>{
 const facts=[
 attendance(90,2026),
 fact('WORKFORCE',{staffCategory:'ALL',measureUnit:'HEADCOUNT',learningAreaCode:null,required:10,deployed:8}),
 fact('COMPETENCY',{assessmentCode:'A',instrumentVersion:'V1',gradeCode:'G1',learningAreaCode:'MATH',competencyCode:'C',assessed:20,attained:15}),
 fact('FACILITY',{category:'CLASSROOM',total:5,usable:4,capacity:100,occupancy:110}),
 fact('ICT_ASSET',{assetCategory:'TABLET',inventory:20,operational:15,faulty:4}),
 fact('PATHWAY',{recordType:'OFFER',gradeCode:'G10',pathwayCode:'STEM',combinationCode:'DEMO-STEM-01',demand:null,confirmed:null,unresolved:null,capacity:20,enrolled:18,teacherRequired:4,teacherDeployed:2,roomRequired:2,roomReady:1}),
 fact('INCLUSION_ACCESS',{categoryCode:'SANITATION',required:10,assessed:8,accessible:5}),
 fact('INCLUSION_DEVICE',{categoryCode:'MOBILITY',required:10,available:7,functional:5}),
 fact('INCLUSION_STAFF',{categoryCode:'SPECIALIST_TEACHER',required:10,deployed:5}),
 fact('INCLUSION',{level:'PRIMARY',gradeCode:'G1',provisionMode:'MAINSTREAM',enrolled:20,supportRequired:3,supportPlanned:2,supportReceived:1})
 ];
 const r=schoolGenome(school,[period('c',2026,1,facts)],domains);
 assert.equal(new Set(r.series.map(s=>s.domain)).size,5);
 assert.equal(find(r,'Teacher allocation gap').points[0].value,'2.000000');
 assert.equal(find(r,'Room readiness gap').points[0].value,'1.000000');
 assert.equal(find(r,'Competency attainment').points[0].value,'75.000000');
 assert.ok(r.series.some(s=>s.profile==='INCLUSION_DEVICE'));assert.ok(!r.series.some(s=>s.profile==='INCLUSION'));
 assert.equal(r.lineageDigest,schoolGenome(school,[period('c',2026,1,facts.slice(0,-1))],domains).lineageDigest);
 const learner=schoolGenome(school,[period('c',2026,1,facts.filter(f=>['ATTENDANCE','PATHWAY','INCLUSION'].includes(f.kind)))],['LEARNERS']);
 assert.equal(find(learner,'Teacher allocation gap'),undefined);assert.equal(find(learner,'Room readiness gap'),undefined);
});
test('twin rejects cross-school facts, unentitled domains, duplicate logical facts, changing curriculum and invalid observation timing',()=>{
 const f=attendance(90,2026),p=period('a',2026,1,[f]);
 assert.throws(()=>schoolGenome(school,[{...p,facts:[{...f,institutionId:'other'}]}],['LEARNERS']));
 assert.throws(()=>schoolGenome(school,[p],['ICT']));
 assert.throws(()=>schoolGenome(school,[{...p,facts:[f,f]}],['LEARNERS']));
 assert.throws(()=>schoolGenome(school,[{...p,facts:[{...f,observedAt:new Date('2025-01-01')}]}],['LEARNERS']));
 assert.throws(()=>schoolGenome(school,[{...p,levels:['SENIOR']}],['LEARNERS']));
 assert.throws(()=>schoolGenome(school,[p,{...period('b',2025,1,[]),curriculumId:'other'}],['LEARNERS']));
});
