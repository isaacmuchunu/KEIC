import type {Baseline} from './scenario';
import {canonical} from './import-validation';
import {createHash} from 'node:crypto';
export const policyVersion='E22-PORTFOLIO-v1';
export type PortfolioBaseline={enrolment:Baseline;staffing:Baseline;facilities:Baseline};
export type Plan={name:string;enrolmentGrowthBps:number;staffGrowthBps:number;facilityGrowthBps:number;staffBudgetKes:number;facilityBudgetKes:number;maxHires:number;maxTransfers:number;maxSeats:number;hireCostKes:number;transferCostKes:number;seatCostKes:number};
export type Policy={years:number;budgetKes:number;growthStressBps:number;costStressBps:number;alternatives:Plan[]};
type Allocation={additions:{id:string;units:number}[];transfers:{fromId:string;toId:string;units:number}[]};
export const policyDigest=(x:unknown)=>createHash('sha256').update(canonical(x)).digest('hex');
const int=(x:number,min:number,max:number)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const sum=(xs:number[])=>xs.reduce((a,b)=>a+b,0);
function project(v:number,bps:number,years:number){
 const denominator=10000n**BigInt(years),numerator=BigInt(v)*BigInt(10000+bps)**BigInt(years);
 return Number((numerator+denominator-1n)/denominator);
}
const cost=(v:number,bps:number)=>project(v,bps,1);
function validate(b:PortfolioBaseline,p:Policy){
 const parts=[b.enrolment,b.staffing,b.facilities],anchor=parts[0];
 if(parts.some((x,i)=>x.mode!==['ENROLMENT','STAFFING','FACILITIES'][i]||x.domain!==['LEARNERS','WORKFORCE','INFRASTRUCTURE'][i]||x.rootId!==anchor.rootId||x.periodId!==anchor.periodId||x.publicationVersion!==anchor.publicationVersion||!x.schools.length||x.schools.length>500||new Set(x.schools.map(s=>s.id)).size!==x.schools.length||x.schools.some(s=>!int(s.demand,0,1e9)||(i===0?s.resource!==null:s.resource===null||!int(s.resource,0,1e9)))))throw Error('BASELINE_INTEGRITY');
 const staff=b.staffing.schools.map(s=>s.id).sort(),facility=b.facilities.schools.map(s=>s.id).sort();
 if(canonical(staff)!==canonical(facility)||b.enrolment.schools.some(s=>!staff.includes(s.id)))throw Error('INCOMPATIBLE_SCOPE');
 if(!int(p.years,1,5)||!int(p.budgetKes,0,1e12)||!int(p.growthStressBps,0,5000)||!int(p.costStressBps,0,5000)||!Array.isArray(p.alternatives)||p.alternatives.length<2||p.alternatives.length>4)throw Error('POLICY_CONSTRAINT');
 const names=new Set<string>(),signatures=new Set<string>();
 for(const x of p.alternatives){
  if(typeof x.name!=='string'||x.name.trim().length<3||x.name.length>100||names.has(x.name.trim().toLowerCase())||![x.enrolmentGrowthBps,x.staffGrowthBps,x.facilityGrowthBps].every(v=>int(v,-5000,10000))||![x.staffBudgetKes,x.facilityBudgetKes].every(v=>int(v,0,1e12))||x.staffBudgetKes+x.facilityBudgetKes>p.budgetKes||![x.maxHires,x.maxTransfers,x.maxSeats].every(v=>int(v,0,1e6))||![x.hireCostKes,x.transferCostKes,x.seatCostKes].every(v=>int(v,1,1e7)))throw Error('ALTERNATIVE_CONSTRAINT');
  const {name,...rest}=x,sig=canonical(rest);if(signatures.has(sig))throw Error('DUPLICATE_ALTERNATIVE');signatures.add(sig);names.add(name.trim().toLowerCase());
 }
}
function allocate(b:Baseline,years:number,growth:number,budget:number,maxAdd:number,maxMove:number,addCost:number,moveCost:number):Allocation{
 const rows=[...b.schools].sort((a,c)=>a.code.localeCompare(c.code)||a.id.localeCompare(c.id)).map(s=>({...s,need:Math.max(0,project(s.demand,growth,years)-s.resource!),surplus:Math.max(0,s.resource!-Math.max(s.demand,project(s.demand,growth,years)))}));
 let remaining=sum(rows.map(s=>s.need)),cash=budget,added=0,moved=0;
 const types=[{key:'add',cost:addCost,cap:maxAdd},{key:'move',cost:moveCost,cap:Math.min(maxMove,sum(rows.map(s=>s.surplus)))}].sort((a,c)=>a.cost-c.cost||a.key.localeCompare(c.key));
 for(const t of types){const n=Math.min(remaining,t.cap,Math.floor(cash/t.cost));remaining-=n;cash-=n*t.cost;if(t.key==='add')added=n;else moved=n;}
 // Minimise the largest absolute remaining deficit after maximising delivered units under uniform costs.
 let low=0,high=Math.max(...rows.map(r=>r.need));
 const fill=(h:number)=>sum(rows.map(r=>Math.max(0,r.need-h)));
 while(low<high){const m=Math.floor((low+high)/2);if(fill(m)>added+moved)low=m+1;else high=m;}
 const recipients=rows.map(r=>({id:r.id,need:r.need,units:Math.max(0,r.need-low)}));
 let remainder=added+moved-sum(recipients.map(r=>r.units));
 for(const r of recipients)if(remainder&&r.need>=low&&r.units<r.need){r.units++;remainder--;}
 if(remainder)throw Error('ALLOCATION_INTEGRITY');
 const donors=rows.filter(r=>r.surplus>0).map(r=>({id:r.id,left:r.surplus}));
 const result:Allocation={additions:[],transfers:[]};let i=0,left=moved;
 for(const r of recipients){let n=Math.min(r.units,left),sent=0;
  while(n){const d=donors[i];if(!d||d.id===r.id)throw Error('DONOR_INTEGRITY');const k=Math.min(n,d.left);result.transfers.push({fromId:d.id,toId:r.id,units:k});d.left-=k;n-=k;sent+=k;left-=k;if(!d.left)i++;}
  if(r.units>sent)result.additions.push({id:r.id,units:r.units-sent});
 }
 if(left)throw Error('TRANSFER_INTEGRITY');return result;
}
function evaluate(b:Baseline,a:Allocation,years:number,growth:number,costStress:number,addCost:number,moveCost:number,budget:number){
 const added=sum(a.additions.map(x=>x.units)),transferred=sum(a.transfers.map(x=>x.units));
 const spent=added*cost(addCost,costStress)+transferred*cost(moveCost,costStress);
 const rows=b.schools.map(s=>{
  const demand=project(s.demand,growth,years),add=a.additions.find(x=>x.id===s.id)?.units??0,incoming=sum(a.transfers.filter(x=>x.toId===s.id).map(x=>x.units)),outgoing=sum(a.transfers.filter(x=>x.fromId===s.id).map(x=>x.units));
  const resource=s.resource!+add+incoming-outgoing;
  return {id:s.id,code:s.code,name:s.name,demand,resource,added:add,incoming,outgoing,deficit:Math.max(demand-resource,0),noActionDeficit:Math.max(demand-s.resource!,0),donorProtected:outgoing<=Math.max(s.resource!-Math.max(s.demand,demand),0)};
 });
 if(sum(rows.map(r=>r.resource))!==sum(b.schools.map(s=>s.resource!))+added)throw Error('RESOURCE_CONSERVATION');
 const deficit=sum(rows.map(r=>r.deficit)),noActionDeficit=sum(rows.map(r=>r.noActionDeficit));
 return {demand:sum(rows.map(r=>r.demand)),resource:sum(rows.map(r=>r.resource)),deficit,noActionDeficit,deficitReduction:noActionDeficit-deficit,largestLocalDeficit:Math.max(...rows.map(r=>r.deficit)),institutionsWithDeficit:rows.filter(r=>r.deficit>0).length,added,transferred,spentKes:spent,feasible:spent<=budget&&rows.every(r=>r.donorProtected&&r.resource>=0),rows};
}
export function simulatePolicy(b:PortfolioBaseline,p:Policy){
 validate(b,p);
 const empty:Allocation={additions:[],transfers:[]};
 const alternatives=p.alternatives.map(x=>{
  // Design once under the joint stress case; evaluate the same fixed allocations in every sensitivity case.
  const staff=allocate(b.staffing,p.years,x.staffGrowthBps+p.growthStressBps,x.staffBudgetKes,x.maxHires,x.maxTransfers,cost(x.hireCostKes,p.costStressBps),cost(x.transferCostKes,p.costStressBps));
  const facilities=allocate(b.facilities,p.years,x.facilityGrowthBps+p.growthStressBps,x.facilityBudgetKes,x.maxSeats,0,cost(x.seatCostKes,p.costStressBps),1);
  const scenario=(name:string,g:number,c:number,detail:boolean)=>{
   const s=evaluate(b.staffing,staff,p.years,x.staffGrowthBps+g,c,x.hireCostKes,x.transferCostKes,x.staffBudgetKes);
   const f=evaluate(b.facilities,facilities,p.years,x.facilityGrowthBps+g,c,x.seatCostKes,1,x.facilityBudgetKes);
   const {rows:sr,...staffing}=s,{rows:fr,...facility}=f,spentKes=s.spentKes+f.spentKes;
   return {name,growthShockBps:g,costShockBps:c,spentKes,unspentKes:p.budgetKes-spentKes,feasible:s.feasible&&f.feasible&&spentKes<=p.budgetKes,staffing,facilities:facility,...(detail?{staffRows:sr,facilityRows:fr}:{})};
  };
  const normal=scenario('Central',0,0,true),stress=scenario('Joint stress',p.growthStressBps,p.costStressBps,true);
  if(!normal.feasible||!stress.feasible||stress.staffing.added>x.maxHires||stress.staffing.transferred>x.maxTransfers||stress.facilities.added>x.maxSeats||stress.facilities.transferred!==0)throw Error('PLAN_VERIFICATION');
  const trajectory=Array.from({length:p.years+1},(_,year)=>({year,central:sum(b.enrolment.schools.map(s=>project(s.demand,x.enrolmentGrowthBps,year))),low:sum(b.enrolment.schools.map(s=>project(s.demand,Math.max(-9999,x.enrolmentGrowthBps-p.growthStressBps),year))),high:sum(b.enrolment.schools.map(s=>project(s.demand,x.enrolmentGrowthBps+p.growthStressBps,year)))}));
  return {name:x.name.trim(),assumptions:x,allocation:{staffing:staff,facilities},trajectory,normal,stress,sensitivity:[scenario('Growth only',p.growthStressBps,0,false),scenario('Cost only',0,p.costStressBps,false),scenario('Lower growth',-Math.min(p.growthStressBps,4999),0,false)]};
 });
 const base={enrolment:sum(b.enrolment.schools.map(s=>s.demand)),staffing:evaluate(b.staffing,empty,1,0,0,1,1,0),facilities:evaluate(b.facilities,empty,1,0,0,1,1,0)};
 const baselineDigest=policyDigest(b);
 return {policyVersion,baselineDigest,baseline:{enrolment:base.enrolment,staffingDeficit:base.staffing.deficit,facilityDeficit:base.facilities.deficit,staffingInstitutions:b.staffing.schools.length,facilityInstitutions:b.facilities.schools.length,enrolmentInstitutions:b.enrolment.schools.length},alternatives,resultDigest:policyDigest({baselineDigest,policyVersion,p,alternatives}),operationalAction:false,interpretation:'CONDITIONAL_PLANNING_NOT_CAUSAL_FORECAST'};
}
