const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixedMethodScore,fairnessAudit,revisionAudit,reviewGate}=require('../dist/domain/model-assurance');
const series=(values,method='DRIFT',support='a')=>({method,measurementSupportDigest:support.repeat(64),lineageDigest:'b'.repeat(64),observations:values.map((value,i)=>({year:2015+i,value}))});
const linear=series(Array.from({length:12},(_,i)=>100+10*i));
const shifted=series(Array.from({length:12},(_,i)=>100+10*Math.min(i,7)));
const limits={maxWapeBps:1000,maxDisparityBps:500,maxRevisionBps:500};
test('fixed method evaluation retains holdout boundary and handles zero denominators',()=>{
 const s=fixedMethodScore(linear,'DRIFT');assert.equal(s.wapeBps,0);assert.equal(s.biasBps,0);assert.equal(s.holdoutCount,4);
 assert.ok(fixedMethodScore(linear,'NAIVE').wapeBps>0);
 assert.equal(fixedMethodScore(series(Array(12).fill(0)),'NAIVE').wapeBps,null);
 assert.throws(()=>fixedMethodScore({...linear,observations:linear.observations.slice(1)},'DRIFT'));
});
test('fairness audit compares same fixed method on disaggregated series and fails closed with missing or small groups',()=>{
 const pass=fairnessAudit('DRIFT',true,{M:linear,F:linear},limits);assert.equal(pass.status,'WITHIN_LIMIT');assert.equal(pass.disparityBps,0);assert.equal(reviewGate(fixedMethodScore(linear,'DRIFT'),pass,limits),true);
 const fail=fairnessAudit('DRIFT',true,{M:linear,F:shifted},{...limits,maxDisparityBps:0});assert.equal(fail.status,'LIMIT_EXCEEDED');assert.equal(reviewGate(fixedMethodScore(linear,'DRIFT'),fail,limits),false);
 for(const F of [null,series(Array(12).fill(19)),{...linear,observations:linear.observations.map(o=>({...o,year:o.year-1}))}]){
  const r=fairnessAudit('DRIFT',true,{M:linear,F},limits);assert.equal(r.status,'INSUFFICIENT_EVIDENCE');assert.deepEqual(r.groups,[]);assert.equal(reviewGate(fixedMethodScore(linear,'DRIFT'),r,limits),false);
 }
 assert.equal(fairnessAudit('DRIFT',false,{M:null,F:null},limits).status,'NOT_APPLICABLE');
});
test('publication revision audit preserves original method and refuses changed measurement support',()=>{
 const same=revisionAudit(linear,{...linear,method:'NAIVE'},limits);assert.equal(same.status,'WITHIN_LIMIT');assert.equal(same.revisionBps,0);assert.equal(same.currentScore.method,'DRIFT');
 const changed=revisionAudit(linear,shifted,limits);assert.equal(changed.status,'LIMIT_EXCEEDED');assert.ok(changed.revisionBps>500);
 assert.equal(revisionAudit(linear,{...linear,measurementSupportDigest:'c'.repeat(64)},limits).status,'INCOMPARABLE');
 assert.throws(()=>revisionAudit(linear,linear,{...limits,maxRevisionBps:-1}));
});
