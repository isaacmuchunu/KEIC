const {test}=require('node:test');
const assert=require('node:assert/strict');
const {profiles,profileFor,advancedProfile,profileFilters}=require('../dist/domain/advanced-profile');
let seq=0;
const fact=(kind,institutionId,payload,sourceCode='DEMO-FEED',date='2026-02-01T00:00:00Z')=>({id:'f'+(++seq),logicalKey:'k'+seq,institutionId,kind,payload,sourceCode,observedAt:new Date(date)});
const run=(code,f,ids,rows,previous)=>advancedProfile(profileFor(code),f,ids,rows,previous);
const measure=(r,k)=>r.metrics.find(x=>x.key===k);
test('eight exact profiles cover all five domains and reject unknown or incomplete cohorts',()=>{
 assert.equal(profiles.length,8);assert.equal(new Set(profiles.map(p=>p.domain)).size,5);
 assert.throws(()=>profileFilters(profileFor('ATTENDANCE'),{}));
 assert.throws(()=>profileFilters(profileFor('ATTENDANCE'),{gradeCode:'G13'}));
 assert.throws(()=>profileFilters(profileFor('WORKFORCE'),{staffCategory:'ALL',measureUnit:'MIXED'}));
 assert.throws(()=>profileFilters(profileFor('CONNECTIVITY'),{assetCategory:'TABLET'}));
 assert.throws(()=>profileFilters(profileFor('TRANSITION'),{originGradeCode:'G9',destinationLevel:'TERTIARY'}));
});
test('enrolment equity requires all three same-source simultaneous cells; missing is not zero',()=>{
 const cell=(id,sex,count,source)=>fact('ENROLMENT',id,{level:'PRIMARY',gradeCode:'G1',sexCode:sex,count},source);
 const rows=[cell('a','M',12),cell('a','F',18),cell('a','UNKNOWN',0),cell('b','M',10),cell('b','F',10),cell('c','M',4),cell('c','F',5,'DEMO-OTHER'),cell('c','UNKNOWN',0)];
 const r=run('ENROLMENT_EQUITY',{gradeCode:'G1'},['a','b','c','d'],rows);
 assert.deepEqual(r.quality,{eligibleInstitutions:4,observedInstitutions:3,eligibleCellsPresent:1,missingInstitutions:1,excludedIncompleteInstitutions:2});
 assert.equal(measure(r,'reported_enrolment').value,'30.000000');assert.equal(measure(r,'reported_enrolment').status,'PARTIAL');assert.equal(r.sexComposition.femaleShareKnownPercent,'60.000000');assert.equal(r.sexComposition.femaleToMaleRatio,'1.500000');
 assert.equal(measure(r,'reported_enrolment').distribution,null);
 assert.equal(r.lineageDigest,run('ENROLMENT_EQUITY',{gradeCode:'G1'},['d','c','b','a'],[...rows].reverse()).lineageDigest);
 const sne=['M','F','UNKNOWN'].map((sexCode,i)=>fact('ENROLMENT','s',{level:'SNE',gradeCode:'SNE_FOUNDATION',sexCode,count:i}));
 assert.equal(run('ENROLMENT_EQUITY',{gradeCode:'SNE_FOUNDATION'},['s'],sne).metrics[0].value,'3.000000');
});
test('attendance uses weighted aggregate and unweighted institution quartiles; matched comparison excludes missing and new schools',()=>{
 const row=(id,n,d)=>fact('ATTENDANCE',id,{gradeCode:'G1',attendedDays:n,expectedDays:d});
 const current=[row('a',90,100),row('b',20,40),row('c',8,10)];
 const r=run('ATTENDANCE',{gradeCode:'G1'},['a','b','c','d'],current,{schoolIds:['a','b','d','z'],facts:[row('a',80,100),row('b',10,40),row('z',10,10)]});
 const m=r.metrics[0];assert.equal(m.value,'78.666667');assert.equal(m.distribution.median,'80.000000');assert.equal(m.distribution.q1,'65.000000');assert.equal(m.distribution.q3,'85.000000');assert.equal(m.availableInstitutions,3);
 assert.equal(r.comparison[0].matchedInstitutions,2);assert.equal(r.comparison[0].changeUnit,'percentage_points');assert.equal(r.comparison[0].before,'64.285714');assert.equal(r.comparison[0].after,'78.571429');assert.equal(r.comparison[0].absoluteChange,'14.285715');
});
test('workforce keeps establishment deficits and surpluses local; excludes subject allocations',()=>{
 const row=(id,required,deployed,learningAreaCode=null)=>fact('WORKFORCE',id,{staffCategory:'ALL',measureUnit:'HEADCOUNT',learningAreaCode,required,deployed});
 const r=run('WORKFORCE',{staffCategory:'ALL',measureUnit:'HEADCOUNT'},['a','b'],[row('a',10,5),row('b',10,15),row('a',100,0,'MATH')]);
 assert.equal(measure(r,'teacher_coverage').value,'100.000000');assert.equal(measure(r,'teacher_shortage').value,'5.000000');assert.equal(measure(r,'teacher_surplus').value,'5.000000');
});
test('learning cohorts retain instrument versions and transition does not infer dropout',()=>{
 const f={assessmentCode:'A',instrumentVersion:'V1',gradeCode:'G7',learningAreaCode:'MATH',competencyCode:'C'};
 const r=run('LEARNING',f,['a'],[fact('COMPETENCY','a',{...f,assessed:20,attained:15}),fact('COMPETENCY','a',{...f,instrumentVersion:'V2',assessed:20,attained:0})]);
 assert.equal(r.metrics[0].value,'75.000000');
 const t={originGradeCode:'G9',destinationLevel:'SENIOR'};
 const tr=run('TRANSITION',t,['a'],[fact('TRANSITION','a',{...t,eligible:40,confirmed:30,unresolved:5})]);
 assert.equal(tr.metrics[0].value,'75.000000');assert.equal(tr.metrics[1].value,'12.500000');
});
test('facility and ICT profiles preserve capacity overload and known/unknown connectivity',()=>{
 const f=run('FACILITIES',{category:'CLASSROOM'},['a','b'],[fact('FACILITY','a',{category:'CLASSROOM',total:5,usable:4,capacity:100,occupancy:120}),fact('FACILITY','b',{category:'CLASSROOM',total:5,usable:5,capacity:100,occupancy:50})]);
 assert.equal(measure(f,'usable_facility_rate').value,'90.000000');assert.equal(measure(f,'capacity_deficit').value,'20.000000');
 const d=run('DEVICES',{assetCategory:'TABLET'},['a'],[fact('ICT_ASSET','a',{assetCategory:'TABLET',inventory:20,operational:15,faulty:4})]);assert.equal(d.metrics[0].value,'75.000000');assert.equal(d.metrics[1].value,'20.000000');
 const c=run('CONNECTIVITY',{},['a','b','c'],[fact('CONNECTIVITY','a',{connected:true,availableMinutes:80,observedMinutes:100}),fact('CONNECTIVITY','b',{connected:false,availableMinutes:0,observedMinutes:100}),fact('CONNECTIVITY','c',{connected:null,availableMinutes:null,observedMinutes:null})]);
 assert.equal(c.metrics[0].value,'50.000000');assert.equal(c.metrics[1].value,'40.000000');assert.equal(c.metrics[0].availableInstitutions,2);
});
test('ambiguous, out-of-scope and non-synthetic facts fail closed; zero denominators remain unavailable',()=>{
 const f=fact('ATTENDANCE','a',{gradeCode:'G1',attendedDays:0,expectedDays:0});
 assert.equal(run('ATTENDANCE',{gradeCode:'G1'},['a'],[f]).metrics[0].value,null);
 assert.throws(()=>run('ATTENDANCE',{gradeCode:'G1'},['a'],[f,f]));
 assert.throws(()=>run('ATTENDANCE',{gradeCode:'G1'},['b'],[f]));
 assert.throws(()=>run('ATTENDANCE',{gradeCode:'G1'},['a'],[{...f,sourceCode:'LIVE'}]));
});
