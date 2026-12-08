const test=require('node:test');const assert=require('node:assert/strict');
const {completeness,resourceRatio,change,freshness}=require('../dist/domain/cross-domain');
let i=0;const f=(kind,payload,at='2026-02-01')=>({id:String(++i),logicalKey:String(i),institutionId:'school',kind,payload,observedAt:new Date(at)});
const expected=['M','F'].map(sexCode=>({gradeCode:'G1',level:'PRIMARY',sexCode}));
const enrol=expected.map(p=>f('ENROLMENT',{...p,count:20}));
test('expected cells distinguish missing and zero reporting',()=>{assert.equal(completeness(enrol,expected).complete,true);assert.equal(completeness(enrol.slice(0,1),expected).reportedCells,1);assert.equal(completeness([f('ENROLMENT',{...expected[0],count:0})],expected).reportedCells,1);});
test('cross-domain ratios use whole-school headcount and operational assets',()=>{
 const teacher=f('WORKFORCE',{staffCategory:'ALL',measureUnit:'HEADCOUNT',deployed:2,required:3});
 const subject=f('WORKFORCE',{staffCategory:'ALL',measureUnit:'HEADCOUNT',learningAreaCode:'MATH',deployed:1});
 assert.equal(resourceRatio('learner_teacher_ratio',[...enrol,teacher,subject],'school',expected,'ALL',30).value,'20.000000');
 assert.equal(resourceRatio('learner_device_ratio',[...enrol,f('ICT_ASSET',{assetCategory:'TABLET',inventory:20,operational:10})],'school',expected,'TABLET',30).value,'4.000000');
 assert.equal(resourceRatio('learner_capacity_ratio',[...enrol,f('FACILITY',{category:'CLASSROOM',capacity:25})],'school',expected,'CLASSROOM',30).value,'1.600000');
});
test('incomplete counts, time skew and zero resource fail closed',()=>{
 const teacher=f('WORKFORCE',{staffCategory:'ALL',measureUnit:'HEADCOUNT',deployed:2},'2026-03-25');
 assert.equal(resourceRatio('learner_teacher_ratio',[enrol[0],teacher],'school',expected,'ALL',30).reason,'INCOMPLETE_ENROLMENT_CELLS');
 assert.equal(resourceRatio('learner_teacher_ratio',[...enrol,teacher],'school',expected,'ALL',30).reason,'OBSERVATION_WINDOW_MISMATCH');
 assert.equal(resourceRatio('learner_device_ratio',[...enrol,f('ICT_ASSET',{assetCategory:'TABLET',operational:0})],'school',expected,'TABLET',30).reason,'ZERO_RESOURCE_DENOMINATOR');
});
test('symmetric ratio decomposition sums to total change',()=>{
 const a={status:'AVAILABLE',value:'50',numerator:'10',denominator:'20'},b={status:'AVAILABLE',value:'75',numerator:'30',denominator:'40'};
 const r=change(a,b,100);assert.equal(r.absoluteChange,'25.000000');assert.equal(Number(r.numeratorEffect)+Number(r.denominatorEffect),25);assert.equal(r.relativeChangePercent,'50.000000');
 assert.equal(change({...a,status:'PARTIAL'},b).status,'UNAVAILABLE');
});
test('freshness distinguishes stale and unknown SLA',()=>{assert.equal(freshness(new Date('2026-01-01'),new Date('2026-01-03'),24).status,'STALE');assert.equal(freshness(new Date('2026-01-01'),new Date('2026-01-03'),null).status,'NO_REFRESH_EXPECTATION');});
