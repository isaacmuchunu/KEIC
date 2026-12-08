const test=require('node:test');const assert=require('node:assert/strict');const {plansFor,retryDelayMs}=require('../dist/domain/materialisation');
const f=(kind,payload)=>({id:'x',logicalKey:'k',institutionId:'s',kind,payload,observedAt:new Date()});
test('plans are deterministic, deduplicated and derived from observed dimensions',()=>{
 const a=f('ENROLMENT',{level:'PRIMARY',gradeCode:'G2',sexCode:'F',count:3});
 const b=f('ENROLMENT',{level:'PRIMARY',gradeCode:'G2',sexCode:'M',count:5});
 assert.deepEqual(plansFor([a,b]),plansFor([b,a]));
 assert.ok(plansFor([a,b]).some(p=>p.dimensionKey==='{}'));
 assert.equal(plansFor([a,a]).length,plansFor([a]).length);
 assert.ok(plansFor([a,b]).every(p=>p.metric.code==='reported_enrolment'));
});
test('bounded exponential backoff',()=>{assert.equal(retryDelayMs(1),1000);assert.equal(retryDelayMs(2),2000);assert.equal(retryDelayMs(100),300000);});
