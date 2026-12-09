const {test}=require('node:test');const assert=require('node:assert/strict');
const {validatePayload,dimensions}=require('../dist/domain/import-validation');
const {inclusionFilter,inclusionAnalysis,allocateGap}=require('../dist/domain/inclusion-intelligence');
const schools=['a','b'].map(id=>({id,code:'DEMO-'+id,name:'Synthetic '+id}));
const row=(institutionId,payload)=>({id:'fact-'+institutionId,institutionId,payload});
const f={level:'SNE',gradeCode:'SNE_FOUNDATION',provisionMode:'STAGE_BASED'};
const learner={...f,enrolled:50,supportRequired:30,supportPlanned:20,supportReceived:20};
const baseline={kind:'INCLUSION',filters:f,schools,facts:[row('a',learner),row('b',learner)],allowSchoolResources:true,page:0};
test('inclusive cohorts use canonical mainstream grades or stage-based SNE only',()=>{
 for(const g of ['SNE_FOUNDATION','SNE_INTERMEDIATE','SNE_PREVOCATIONAL','SNE_VOCATIONAL'])assert.deepEqual(validatePayload('INCLUSION',{...learner,gradeCode:g}),[]);
 for(const [level,gradeCode] of [['PRE_PRIMARY','PP2'],['PRIMARY','G6'],['JUNIOR','G9'],['SENIOR','G12']])assert.deepEqual(validatePayload('INCLUSION',{...learner,level,gradeCode,provisionMode:'MAINSTREAM'}),[]);
 for(const p of [{...learner,gradeCode:'G1'},{...learner,provisionMode:'MAINSTREAM'},{...learner,supportReceived:31},{...learner,learnerName:'private'},{...learner,enrolled:-1}])assert.ok(validatePayload('INCLUSION',p).length);
 assert.deepEqual(dimensions('INCLUSION',learner),f);
 assert.throws(()=>inclusionFilter('INCLUSION',{...f,sex:'F'}));
});
test('support family suppresses small and incomplete cells, never returns institution rows',()=>{
 const r=inclusionAnalysis(baseline);assert.equal(r.counts.enrolled,100);assert.equal(r.localGap,20);assert.equal(r.quality.status,'AVAILABLE');assert.deepEqual(r.rows,[]);assert.equal(r.totalRows,0);
 for(const facts of [[row('a',learner)],[row('a',{...learner,supportReceived:29}),row('b',{...learner,supportReceived:30})]]){
  const s=inclusionAnalysis({...baseline,facts});assert.equal(s.quality.status,'SUPPRESSED');assert.ok(Object.values(s.counts).every(x=>x===null));assert.equal(s.localGap,null);assert.equal(s.coveragePercent,null);
 }
 const missing=inclusionAnalysis({...baseline,facts:[]});assert.equal(missing.quality.status,'UNAVAILABLE');assert.equal(missing.counts.enrolled,null);
 assert.throws(()=>inclusionAnalysis({...baseline,budgetUnits:5}));
 assert.throws(()=>inclusionAnalysis({...baseline,facts:[row('x',learner)]}));
 assert.throws(()=>inclusionAnalysis({...baseline,facts:[...baseline.facts,baseline.facts[0]]}));
});
test('accessibility, assistive devices and specialist staff have independent exact categories and non-netted gaps',()=>{
 const cases=[['INCLUSION_ACCESS','SANITATION',{required:10,assessed:8,accessible:5},{required:10,assessed:10,accessible:10},5,75],
 ['INCLUSION_DEVICE','MOBILITY',{required:10,available:7,functional:5},{required:10,available:20,functional:20},5,75],
 ['INCLUSION_STAFF','SPECIALIST_TEACHER',{required:10,deployed:5},{required:10,deployed:20},5,75]];
 for(const [kind,categoryCode,a,b,gap,coverage] of cases){
  const input={kind,filters:{categoryCode},schools,facts:[row('a',{categoryCode,...a}),row('b',{categoryCode,...b})],allowSchoolResources:true,page:0,budgetUnits:3};
  const r=inclusionAnalysis(input);assert.equal(r.localGap,gap);assert.equal(r.coveragePercent,coverage);assert.equal(r.plan.used,3);assert.equal(r.plan.allocations.find(x=>x.id==='a').remaining,2);
  const partial=inclusionAnalysis({...input,facts:input.facts.slice(0,1)});assert.equal(partial.quality.status,'PARTIAL');assert.equal(partial.plan.status,'INCOMPLETE_REPORTING');assert.equal(partial.rows[1].gap,null);
  const hidden=inclusionAnalysis({...input,budgetUnits:undefined,allowSchoolResources:false});assert.deepEqual(hidden.rows,[]);assert.throws(()=>inclusionAnalysis({...input,allowSchoolResources:false}));
  assert.ok(validatePayload(kind,{categoryCode:'UNKNOWN',...a}).length);
 }
});
test('resource what-if uses deterministic largest remainder and cannot exceed local deficits or budget',()=>{
 const gaps=[{id:'b',gap:3},{id:'a',gap:3},{id:'c',gap:1}];
 const a=allocateGap(gaps,4);assert.equal(a.used,4);assert.equal(a.unused,0);assert.deepEqual(a,allocateGap([...gaps].reverse(),4));assert.deepEqual(a.allocations.map(x=>x.allocated),[2,2,0]);
 const b=allocateGap(gaps,20);assert.equal(b.used,7);assert.equal(b.unused,13);assert.ok(b.allocations.every(x=>x.remaining===0));
 assert.equal(allocateGap([{id:'a',gap:0}],5).unused,5);assert.throws(()=>allocateGap(gaps,-1));assert.throws(()=>allocateGap([...gaps,gaps[0]],4));
});
