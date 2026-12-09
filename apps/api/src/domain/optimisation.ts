import {compare,type Baseline,type Alternative,type Assumptions} from './scenario';
export const optimisationVersion='E13-ALLOC-v1';
export interface AllocationPolicy{budgetKes:number;maxAddedUnits:number;maxTransferredUnits:number;growthBps:number;growthStressBps:number;costStressBps:number;unitCostKes:number;transferCostKes:number}
const int=(v:number,min:number,max:number)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const scaled=(v:number,bps:number)=>Number((BigInt(v)*BigInt(10000+bps)+9999n)/10000n);
const total=(v:number[])=>v.reduce((s,x)=>s+x,0);
export function optimise(b:Baseline,p:AllocationPolicy){
 if(!['STAFFING','FACILITIES'].includes(b.mode)||!b.schools.length||b.schools.length>500||new Set(b.schools.map(x=>x.id)).size!==b.schools.length||b.schools.some(x=>!int(x.demand,0,1e9)||x.resource===null||!int(x.resource,0,1e9)))throw Error('INVALID_BASELINE');
 if(!int(p.budgetKes,0,1e12)||!int(p.maxAddedUnits,0,1e6)||!int(p.maxTransferredUnits,0,1e6)||!int(p.growthBps,-5000,10000)||!int(p.growthStressBps,0,5000)||!int(p.costStressBps,0,5000)||!int(p.unitCostKes,1,1e7)||!int(p.transferCostKes,b.mode==='STAFFING'?1:0,b.mode==='STAFFING'?1e7:0)||b.mode==='FACILITIES'&&p.maxTransferredUnits!==0)throw Error('INVALID_POLICY');
 const schools=[...b.schools].sort((a,c)=>a.code.localeCompare(c.code)||a.id.localeCompare(c.id)).map(x=>({...x,need:Math.max(0,scaled(x.demand,p.growthBps+p.growthStressBps)-x.resource!),surplus:Math.max(0,x.resource!-Math.max(x.demand,scaled(x.demand,p.growthBps+p.growthStressBps)))}));
 const demand=total(schools.map(x=>x.need)),surplus=total(schools.map(x=>x.surplus));
 const types=[{kind:'add' as const,cost:scaled(p.unitCostKes,p.costStressBps),cap:p.maxAddedUnits},...(b.mode==='STAFFING'?[{kind:'move' as const,cost:scaled(p.transferCostKes,p.costStressBps),cap:Math.min(surplus,p.maxTransferredUnits)}]:[])].sort((a,c)=>a.cost-c.cost||(a.kind==='move'?-1:1));
 let remaining=demand,budget=p.budgetKes,add=0,move=0;
 for(const t of types){const units=Math.min(remaining,t.cap,Math.floor(budget/t.cost));remaining-=units;budget-=units*t.cost;if(t.kind==='add')add=units;else move=units;}
 // For the fixed number of delivered units, water-fill largest absolute remaining shortages.
 // Binary search a residual deficit threshold; remaining ties use stable institution code order.
 let low=0,high=Math.max(0,...schools.map(s=>s.need));
 const fill=(h:number)=>total(schools.map(s=>Math.max(0,s.need-h)));
 while(low<high){const mid=Math.floor((low+high)/2);if(fill(mid)>add+move)low=mid+1;else high=mid;}
 const shares=schools.map(s=>({id:s.id,units:Math.max(0,s.need-low),need:s.need}));
 let remainder=add+move-total(shares.map(s=>s.units));
 for(const s of shares){if(remainder&&s.need>=low&&s.units<s.need){s.units++;remainder--;}}
 if(remainder)throw Error('ALLOCATION_INVARIANT');
 const donors=schools.filter(s=>s.surplus>0).map(s=>({id:s.id,remaining:s.surplus}));let i=0,moveLeft=move;
 const proposal:Alternative={name:'Optimised allocation',growthBps:p.growthBps,unitCostKes:p.unitCostKes,transferCostKes:p.transferCostKes,additions:[],transfers:[]};
 for(const s of shares){let requested=Math.min(s.units,moveLeft),moved=0;while(requested){const d=donors[i];if(!d||d.id===s.id)throw Error('DONOR_INVARIANT');const n=Math.min(d.remaining,requested);proposal.transfers.push({fromId:d.id,toId:s.id,units:n});d.remaining-=n;requested-=n;moved+=n;moveLeft-=n;if(!d.remaining)i++;}if(s.units>moved)proposal.additions.push({institutionId:s.id,units:s.units-moved});}
 const reference:Alternative={...proposal,name:'No additional allocation',additions:[],transfers:[]};
 if(!add&&!move)return {policyVersion:optimisationVersion,status:'NO_FEASIBLE_IMPROVEMENT' as const,proposal:null,assumptions:null,result:null,unmetStressDemand:demand,operationalAction:false};
 const assumptions:Assumptions={budgetKes:p.budgetKes,maxAddedUnits:p.maxAddedUnits,growthStressBps:p.growthStressBps,costStressBps:p.costStressBps,alternatives:[reference,proposal]};
 const result=compare(b,assumptions),chosen=result.alternatives[1];
 if(!chosen.normal.feasible||!chosen.stress.feasible||chosen.stress.deficit!==remaining)throw Error('VERIFICATION_FAILED');
 return {policyVersion:optimisationVersion,status:'PROPOSAL' as const,proposal,assumptions,result,unmetStressDemand:remaining,operationalAction:false,objective:'MAX_FILLED_STRESS_DEFICIT_THEN_MIN_STRESS_COST_UNIFORM_COSTS',equity:'MINIMISE_LARGEST_ABSOLUTE_RESIDUAL_DEFICITS_STABLE_TIES'};
}
