const {test}=require('node:test'),assert=require('node:assert/strict');
const {simulatePolicy,policyDigest}=require('../dist/domain/policy-simulation');
const {staffBaseline}=require('../lib/synthetic/scenarios.cjs');
const enrolment={...staffBaseline,mode:'ENROLMENT',domain:'LEARNERS',metric:'reported_enrolment',unit:'learners',dimensions:'{"gradeCode":"G2","sexCode":"F"}',schools:staffBaseline.schools.map((s,i)=>({...s,demand:i?150:100,resource:null}))};
const facilities={...staffBaseline,mode:'FACILITIES',domain:'INFRASTRUCTURE',metric:'capacity_utilisation',unit:'capacity_units',dimensions:'{"category":"CLASSROOM"}',schools:staffBaseline.schools.map((s,i)=>({...s,demand:i?120:100,resource:i?100:150}))};
const baseline={enrolment,staffing:staffBaseline,facilities};
const reference={name:'No investment',enrolmentGrowthBps:500,staffGrowthBps:0,facilityGrowthBps:0,staffBudgetKes:0,facilityBudgetKes:0,maxHires:0,maxTransfers:0,maxSeats:0,hireCostKes:300,transferCostKes:100,seatCostKes:20};
const investment={...reference,name:'Balanced investment',staffBudgetKes:1000,facilityBudgetKes:500,maxHires:2,maxTransfers:10,maxSeats:20};
const policy={years:2,budgetKes:1500,growthStressBps:1000,costStressBps:2000,alternatives:[reference,investment]};
test('multi-year policy uses fixed stress-tested allocations with shared budget and non-netted gaps',()=>{
 const r=simulatePolicy(baseline,policy),a=r.alternatives[1];
 assert.equal(r.operationalAction,false);assert.equal(r.baseline.enrolment,250);assert.equal(r.baseline.staffingDeficit,10);assert.equal(r.baseline.facilityDeficit,20);
 assert.equal(a.trajectory[0].central,250);assert.equal(a.trajectory[2].central,277);assert.equal(a.trajectory[2].high,332);
 assert.equal(a.stress.feasible,true);assert.ok(a.stress.spentKes<=1500);
 assert.ok(a.stress.staffing.deficitReduction>0);assert.ok(a.stress.facilities.deficitReduction>0);
 assert.equal(a.normal.staffing.transferred,a.stress.staffing.transferred);assert.equal(a.normal.staffing.added,a.stress.staffing.added);
 assert.ok(a.stress.staffRows.every(s=>s.donorProtected));assert.equal(a.stress.staffing.resource,35+a.stress.staffing.added);
 for(const x of a.sensitivity){assert.equal(x.staffing.transferred,a.stress.staffing.transferred);assert.equal(x.facilities.added,a.stress.facilities.added);assert.ok(x.feasible);}
 assert.equal(r.resultDigest,simulatePolicy(baseline,policy).resultDigest);assert.equal(r.baselineDigest,policyDigest(baseline));
});
test('rejects overspent envelopes, duplicate alternatives, mismatched publication and scope',()=>{
 assert.throws(()=>simulatePolicy(baseline,{...policy,budgetKes:1499}));
 assert.throws(()=>simulatePolicy(baseline,{...policy,alternatives:[reference,{...reference,name:'Duplicate'}]}));
 assert.throws(()=>simulatePolicy({...baseline,facilities:{...facilities,publicationVersion:2}},policy));
 assert.throws(()=>simulatePolicy({...baseline,facilities:{...facilities,schools:facilities.schools.slice(0,1)}},policy));
 assert.throws(()=>simulatePolicy(baseline,{...policy,years:6}));
});
test('zero budget and declining demand never create negative resources or spend; donors cannot be depleted',()=>{
 const r=simulatePolicy(baseline,{years:5,budgetKes:0,growthStressBps:5000,costStressBps:5000,alternatives:[reference,{...reference,name:'Declining needs',staffGrowthBps:-5000,facilityGrowthBps:-5000}]});
 assert.ok(r.alternatives.every(x=>x.stress.spentKes===0&&x.stress.staffing.transferred===0&&x.stress.facilities.added===0));
 const d=simulatePolicy(baseline,{...policy,years:5,alternatives:[reference,{...investment,staffGrowthBps:-5000}]});
 assert.ok(d.alternatives[1].stress.staffRows.every(x=>x.outgoing<=Math.max(0,staffBaseline.schools.find(s=>s.id===x.id).resource-staffBaseline.schools.find(s=>s.id===x.id).demand)));
});
