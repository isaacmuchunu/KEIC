const test=require('node:test');const assert=require('node:assert/strict');
const {factKey,revisionPlan}=require('../dist/domain/publication');
const r={institutionId:'a',periodId:'p',kind:'ENROLMENT',observedAt:'2026-02-01',payload:{level:'PRIMARY',gradeCode:'G1',sexCode:'F',count:20}};
test('fact identity excludes measurement and observation time',()=>{assert.equal(factKey(r),factKey({...r,payload:{...r.payload,count:25}}));assert.notEqual(factKey(r),factKey({...r,payload:{...r.payload,sexCode:'M'}}));});
test('revision requires explicit current same source target',()=>{assert.deepEqual(revisionPlan(null,'a',null),{revision:1,supersedesId:null});const old={id:'v1',revision:1,sourceId:'a'};assert.throws(()=>revisionPlan(old,'b','v1'));assert.throws(()=>revisionPlan(old,'a',null));assert.throws(()=>revisionPlan(old,'a','stale'));assert.deepEqual(revisionPlan(old,'a','v1'),{revision:2,supersedesId:'v1'});});
