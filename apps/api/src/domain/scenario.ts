// Deterministic, synthetic what-if arithmetic. No optimiser, causal forecast, or operational write.
export const scenarioPolicy='E13-SCENARIO-v1';
export const scenarioModes=['ENROLMENT','STAFFING','FACILITIES'] as const;
export type Mode=typeof scenarioModes[number];
export const modeMetric:Record<Mode,string>={ENROLMENT:'reported_enrolment',STAFFING:'teacher_coverage',FACILITIES:'capacity_utilisation'};
export interface SchoolBaseline{id:string;code:string;name:string;demand:number;resource:number|null}
export interface Baseline{rootId:string;periodId:string;publicationVersion:number;domain:string;metric:string;dimensions:string;mode:Mode;unit:string;schools:SchoolBaseline[];lineageDigest:string;policyVersion:string}
export interface Addition{institutionId:string;units:number}
export interface Transfer{fromId:string;toId:string;units:number}
export interface Alternative{name:string;growthBps:number;unitCostKes:number;transferCostKes:number;additions:Addition[];transfers:Transfer[]}
export interface Assumptions{budgetKes:number;maxAddedUnits:number;growthStressBps:number;costStressBps:number;alternatives:Alternative[]}
const integer=(v:number,min:number,max:number)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const sum=(xs:number[])=>xs.reduce((a,b)=>a+b,0);
const ceilBps=(v:number,bps:number)=>Number((BigInt(v)*BigInt(10000+bps)+9999n)/10000n);
function validate(b:Baseline,a:Assumptions){
 const ids=new Set(b.schools.map(s=>s.id));
 if(!scenarioModes.includes(b.mode)||!ids.size||ids.size!==b.schools.length||ids.size>500||b.schools.some(s=>!integer(s.demand,0,1e9)||(b.mode==='ENROLMENT'?s.resource!==null:s.resource===null||!integer(s.resource,0,1e9))))throw Error('INVALID_BASELINE');
 if(!integer(a.budgetKes,0,1e12)||!integer(a.maxAddedUnits,0,1e6)||!integer(a.growthStressBps,0,5000)||!integer(a.costStressBps,0,5000)||!Array.isArray(a.alternatives)||a.alternatives.length<2||a.alternatives.length>5)throw Error('INVALID_CONSTRAINTS');
 const names=new Set<string>(),distinct=new Set<string>();
 for(const x of a.alternatives){
  if(typeof x.name!=='string'||x.name.trim().length<3||x.name.length>100||names.has(x.name.trim().toLowerCase())||!integer(x.growthBps,-5000,10000)||!integer(x.unitCostKes,0,1e7)||!integer(x.transferCostKes,0,1e7)||!Array.isArray(x.additions)||!Array.isArray(x.transfers)||x.additions.length>500||x.transfers.length>500)throw Error('INVALID_ALTERNATIVE');
  names.add(x.name.trim().toLowerCase());
  if(b.mode==='ENROLMENT'&&(x.additions.length||x.transfers.length||x.unitCostKes||x.transferCostKes)||b.mode!=='STAFFING'&&(x.transfers.length||x.transferCostKes))throw Error('MODE_CONSTRAINT');
  if(x.additions.some(v=>!ids.has(v.institutionId)||!integer(v.units,1,1e6))||new Set(x.additions.map(v=>v.institutionId)).size!==x.additions.length||x.transfers.some(v=>!ids.has(v.fromId)||!ids.has(v.toId)||v.fromId===v.toId||!integer(v.units,1,1e6))||new Set(x.transfers.map(v=>v.fromId+'|'+v.toId)).size!==x.transfers.length)throw Error('INVALID_ALLOCATION');
  if(x.additions.length&&x.unitCostKes===0||x.transfers.length&&x.transferCostKes===0)throw Error('COST_REQUIRED');
  if(sum(x.additions.map(v=>v.units))>1e6||sum(x.transfers.map(v=>v.units))>1e6)throw Error('ALLOCATION_LIMIT');
  const signature=JSON.stringify([x.growthBps,x.additions.length?x.unitCostKes:0,x.transfers.length?x.transferCostKes:0,x.additions.map(v=>[v.institutionId,v.units]).sort(),x.transfers.map(v=>[v.fromId,v.toId,v.units]).sort()]);
  if(distinct.has(signature))throw Error('IDENTICAL_ALTERNATIVES');distinct.add(signature);
 }
}
function evaluate(b:Baseline,a:Assumptions,x:Alternative,stress:boolean){
 const growth=x.growthBps+(stress?a.growthStressBps:0),costBps=stress?a.costStressBps:0;
 const added=sum(x.additions.map(v=>v.units)),moved=sum(x.transfers.map(v=>v.units));
 const cost=BigInt(added)*BigInt(ceilBps(x.unitCostKes,costBps))+BigInt(moved)*BigInt(ceilBps(x.transferCostKes,costBps));
 const violations:string[]=[];
 if(cost>BigInt(a.budgetKes))violations.push('BUDGET_EXCEEDED');
 if(added>a.maxAddedUnits)violations.push('ADDITION_LIMIT_EXCEEDED');
 const rows=b.schools.map(s=>{
  const add=x.additions.find(v=>v.institutionId===s.id)?.units??0,incoming=sum(x.transfers.filter(v=>v.toId===s.id).map(v=>v.units)),outgoing=sum(x.transfers.filter(v=>v.fromId===s.id).map(v=>v.units));
  const demand=ceilBps(s.demand,growth),resource=s.resource===null?null:s.resource+add+incoming-outgoing;
  const baselineDeficit=s.resource===null?null:Math.max(0,s.demand-s.resource),deficit=resource===null?null:Math.max(0,demand-resource);
  // No transfer chaining, no hires or incoming moves may be used as donor capacity.
  if(outgoing>0&&s.resource!==null&&(outgoing>Math.max(0,s.resource-Math.max(s.demand,demand))))violations.push('DONOR_PROTECTION:'+s.id);
  if(resource!==null&&resource<0)violations.push('NEGATIVE_RESOURCE:'+s.id);
  return {id:s.id,code:s.code,name:s.name,demand,resource,baselineDeficit,deficit,added:add,incoming,outgoing};
 });
 const demand=sum(rows.map(r=>r.demand)),resource=b.mode==='ENROLMENT'?null:sum(rows.map(r=>r.resource!)),deficit=resource===null?null:sum(rows.map(r=>r.deficit!));
 if(resource!==null&&resource!==sum(b.schools.map(s=>s.resource!))+added)throw Error('RESOURCE_CONSERVATION');
 return {growthBps:growth,costKes:cost.toString(),added,moved,demand,resource,deficit,feasible:violations.length===0,violations,rows};
}
export function compare(b:Baseline,a:Assumptions){
 validate(b,a);
 const baseline={demand:sum(b.schools.map(s=>s.demand)),resource:b.mode==='ENROLMENT'?null:sum(b.schools.map(s=>s.resource!)),deficit:b.mode==='ENROLMENT'?null:sum(b.schools.map(s=>Math.max(0,s.demand-s.resource!)))};
 return {policyVersion:scenarioPolicy,baseline,alternatives:a.alternatives.map(x=>({name:x.name.trim(),normal:evaluate(b,a,x,false),stress:evaluate(b,a,x,true)})),interpretation:'CONDITIONAL_ARITHMETIC_NOT_CAUSAL_OR_OPERATIONAL',operationalAction:false};
}
