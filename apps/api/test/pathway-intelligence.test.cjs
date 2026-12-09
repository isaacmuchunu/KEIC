const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validatePayload,dimensions}=require('../dist/domain/import-validation');
const {pathwayAnalysis}=require('../dist/domain/pathway-intelligence');
const base={recordType:'DEMAND',gradeCode:'G9',pathwayCode:'STEM',combinationCode:'DEMO-STEM-01',demand:null,confirmed:null,unresolved:null,capacity:null,enrolled:null,teacherRequired:null,teacherDeployed:null,roomRequired:null,roomReady:null};
const demand=(n,c,u)=>({...base,demand:n,confirmed:c,unresolved:u});
const offer=(c,e,t=null,d=null,r=null,s=null)=>({...base,recordType:'OFFER',gradeCode:'G10',capacity:c,enrolled:e,teacherRequired:t,teacherDeployed:d,roomRequired:r,roomReady:s});
const school=id=>({id,code:'DEMO-'+id,name:'Demonstration '+id});
const row=(institutionId,payload)=>({id:institutionId+'-'+payload.recordType,institutionId,payload});
const input={pathwayCode:'STEM',combinationCode:'DEMO-STEM-01',gradeCode:'G10',demandSchools:['a','b'].map(school),offerSchools:['c','d'].map(school),demandRows:[row('a',demand(30,20,5)),row('b',demand(20,10,5))],offerRows:[row('c',offer(20,25,4,3,2,1)),row('d',offer(25,10,3,4,2,2))],alignedDemand:true,includeResources:true,page:0};
test('pathway payload separates disjoint first-choice demand from senior-grade provision and requires explicit cells',()=>{
 assert.deepEqual(validatePayload('PATHWAY',demand(0,0,0)),[]);
 assert.deepEqual(validatePayload('PATHWAY',offer(0,0)),[]);
 assert.deepEqual(validatePayload('PATHWAY',{...offer(12,10),gradeCode:'G12'}),[]);
 for(const p of [{...demand(10,9,2)},{...demand(10,9,0),gradeCode:'G10'},{...offer(5,8),demand:0},{...offer(5,8),teacherRequired:2},{...offer(5,8),gradeCode:'G9'},{...offer(5,8),learnerName:'not allowed'}])assert.ok(validatePayload('PATHWAY',p).length);
 const missing={...offer(5,8)};delete missing.roomReady;assert.ok(validatePayload('PATHWAY',missing).length);
 assert.deepEqual(dimensions('PATHWAY',offer(5,8)),{recordType:'OFFER',gradeCode:'G10',pathwayCode:'STEM',combinationCode:'DEMO-STEM-01'});
});
test('aligned demand gap, local vacancies and deficits do not cancel; resource access is independent',()=>{
 const r=pathwayAnalysis(input);
 assert.equal(r.demand.firstChoice.value,50);assert.equal(r.demand.confirmedPercent,60);
 assert.equal(r.offer.capacity.value,45);assert.equal(r.offer.localVacancies.value,15);assert.equal(r.offer.localOverCapacity.value,5);
 assert.equal(r.resources.teachers.localDeficit.value,1);assert.equal(r.resources.rooms.localDeficit.value,1);
 assert.equal(r.comparison.grossDemandMinusCapacity,5);
 const hidden=pathwayAnalysis({...input,includeResources:false});assert.equal(hidden.resources.teachers,null);assert.equal(hidden.rows.find(x=>x.id==='c').teacherDeficit,null);
 assert.notEqual(hidden.lineageDigest,r.lineageDigest);
 assert.equal(pathwayAnalysis({...input,demandRows:[...input.demandRows].reverse()}).lineageDigest,r.lineageDigest);
});
test('missing returns and unknown resources are never interpreted as zero or a certified capacity gap',()=>{
 const r=pathwayAnalysis({...input,demandRows:input.demandRows.slice(0,1),offerRows:[row('c',offer(20,25))]});
 assert.equal(r.demand.firstChoice.status,'PARTIAL');assert.equal(r.comparison.grossDemandMinusCapacity,null);
 assert.equal(r.resources.teachers.required.value,null);assert.equal(r.rows.find(x=>x.id==='d').capacity,null);
 const z=pathwayAnalysis({...input,demandRows:[],offerRows:[],alignedDemand:false});assert.equal(z.offer.capacity.value,null);assert.equal(z.comparison.status,'NOT_ALIGNED');
 assert.throws(()=>pathwayAnalysis({...input,demandRows:[...input.demandRows,input.demandRows[0]]}));
 assert.throws(()=>pathwayAnalysis({...input,offerRows:[row('x',offer(10,5))]}));
 assert.throws(()=>pathwayAnalysis({...input,gradeCode:'G11'}));
});
