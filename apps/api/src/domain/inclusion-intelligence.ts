import {canonical,validatePayload} from './import-validation';
import {inclusionCategories,type InclusionKind} from './inclusion-catalogue';
import {gradeMatchesLevel,educationLevels} from './education-levels';
import {createHash} from 'node:crypto';
export type School={id:string;code:string;name:string};
export type InclusiveRow={id:string;institutionId:string;payload:Record<string,unknown>};
export type InclusiveFilter={level?:string;gradeCode?:string;provisionMode?:string;categoryCode?:string};
export const inclusionDigest=(x:unknown)=>createHash('sha256').update(canonical(x)).digest('hex');
export function inclusionFilter(kind:InclusionKind,input:unknown):InclusiveFilter{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('INVALID_FILTER');
 const f=input as Record<string,unknown>;
 if(kind==='INCLUSION'){
  if(Object.keys(f).length!==3||typeof f.level!=='string'||typeof f.gradeCode!=='string'||!educationLevels.some(l=>l===f.level)||!gradeMatchesLevel(f.level,f.gradeCode)||f.provisionMode!==(f.level==='SNE'?'STAGE_BASED':'MAINSTREAM'))throw Error('INVALID_COHORT');
 }else if(Object.keys(f).length!==1||!inclusionCategories[kind].some(c=>c===f.categoryCode))throw Error('INVALID_CATEGORY');
 return f as InclusiveFilter;
}
const specs={
 INCLUSION:{fields:['enrolled','supportRequired','supportPlanned','supportReceived'],need:'supportRequired',ready:'supportReceived'},
 INCLUSION_ACCESS:{fields:['required','assessed','accessible'],need:'required',ready:'accessible'},
 INCLUSION_DEVICE:{fields:['required','available','functional'],need:'required',ready:'functional'},
 INCLUSION_STAFF:{fields:['required','deployed'],need:'required',ready:'deployed'}
} as const;
const small=(n:number)=>n>0&&n<10;
export function allocateGap(gaps:{id:string;gap:number}[],budget:number){
 if(!Number.isSafeInteger(budget)||budget<0||budget>2147483647||gaps.some(x=>!Number.isSafeInteger(x.gap)||x.gap<0)||new Set(gaps.map(x=>x.id)).size!==gaps.length)throw Error('INVALID_ALLOCATION');
 const total=gaps.reduce((s,x)=>s+BigInt(x.gap),0n),target=BigInt(budget)<total?BigInt(budget):total;
 if(!total)return {used:0,unused:budget,allocations:gaps.map(x=>({...x,allocated:0,remaining:0}))};
 const items=gaps.map(x=>({...x,allocated:Number(BigInt(x.gap)*target/total),remainder:BigInt(x.gap)*target%total}));
 let left=Number(target)-items.reduce((s,x)=>s+x.allocated,0);
 items.sort((a,b)=>a.remainder===b.remainder?a.id.localeCompare(b.id):a.remainder>b.remainder?-1:1);
 for(const x of items){if(left&&x.allocated<x.gap){x.allocated++;left--;}}
 if(left)throw Error('ALLOCATION_INTEGRITY');
 return {used:Number(target),unused:budget-Number(target),allocations:items.map(({remainder,...x})=>({...x,remaining:x.gap-x.allocated})).sort((a,b)=>a.id.localeCompare(b.id))};
}
export function inclusionAnalysis(input:{kind:InclusionKind;filters:InclusiveFilter;schools:School[];facts:InclusiveRow[];allowSchoolResources:boolean;page:number;budgetUnits?:number}){
 const f=inclusionFilter(input.kind,input.filters),spec=specs[input.kind],ids=new Set(input.schools.map(s=>s.id)),index=new Map<string,InclusiveRow>();
 if(ids.size!==input.schools.length||ids.size>5000||input.facts.length>10000||!Number.isSafeInteger(input.page)||input.page<0||input.page>49)throw Error('INCLUSION_LIMIT');
 if(input.budgetUnits!==undefined&&(input.kind==='INCLUSION'||!input.allowSchoolResources||!Number.isSafeInteger(input.budgetUnits)||input.budgetUnits<0||input.budgetUnits>2147483647))throw Error('ALLOCATION_NOT_ALLOWED');
 for(const r of input.facts){
  if(!ids.has(r.institutionId)||index.has(r.institutionId)||validatePayload(input.kind,r.payload).length||!Object.entries(f).every(([k,v])=>r.payload[k]===v))throw Error('INCLUSION_FACT_INTEGRITY');
  index.set(r.institutionId,r);
 }
 const expected=ids.size,reporting=index.size,complete=expected>0&&reporting===expected;
 const rows=[...index.values()],counts=Object.fromEntries(spec.fields.map(k=>[k,rows.reduce((s,r)=>s+Number(r.payload[k]),0)]));
 const gap=rows.reduce((s,r)=>s+Math.max(Number(r.payload[spec.need])-Number(r.payload[spec.ready]),0),0);
 // Entire learner metric family withheld together, including complementary cells.
 // This is a synthetic heuristic, not a complete anti-differencing privacy guarantee.
 const suppress=input.kind==='INCLUSION'&&reporting>0&&(!complete||[...Object.values(counts),counts.enrolled-counts.supportRequired,counts.supportRequired-counts.supportPlanned,counts.supportRequired-counts.supportReceived].some(small));
 const status=suppress?'SUPPRESSED':!reporting?'UNAVAILABLE':complete?'AVAILABLE':'PARTIAL';
 const visible=reporting>0&&!suppress,ratio=visible&&counts[spec.need]>0?Math.min(counts[spec.ready],counts[spec.need])/counts[spec.need]*100:null;
 const allowRows=input.kind!=='INCLUSION'&&input.allowSchoolResources;
 const schools=[...input.schools].sort((a,b)=>a.code.localeCompare(b.code)||a.id.localeCompare(b.id));
 const local=allowRows?schools.slice(input.page*100,input.page*100+100).map(s=>{const r=index.get(s.id);return {...s,counts:r?Object.fromEntries(spec.fields.map(k=>[k,Number(r.payload[k])])):null,gap:r?Math.max(Number(r.payload[spec.need])-Number(r.payload[spec.ready]),0):null};}):[];
 const plan=input.budgetUnits===undefined?null:!complete?{status:'INCOMPLETE_REPORTING',budgetUnits:input.budgetUnits,used:null,unused:null,allocations:[]}:{status:'ADVISORY',budgetUnits:input.budgetUnits,...allocateGap(schools.map(s=>({id:s.id,gap:Math.max(Number(index.get(s.id)!.payload[spec.need])-Number(index.get(s.id)!.payload[spec.ready]),0)})),input.budgetUnits)};
 // Return allocations only for the visible page; totals cover the complete authorised cohort.
 const planPage=plan?{...plan,allocations:plan.allocations.filter(x=>local.some(s=>s.id===x.id))}:null;
 return {kind:input.kind,filters:f,quality:{expected,reporting,missing:expected-reporting,status},counts:visible?counts:Object.fromEntries(spec.fields.map(k=>[k,null])),localGap:visible?gap:null,coveragePercent:ratio,rows:local,page:input.page,totalRows:allowRows?schools.length:0,plan:planPage,lineageDigest:inclusionDigest({kind:input.kind,filters:f,schools:[...ids].sort(),facts:rows.map(r=>r.id).sort(),allowRows,budgetUnits:input.budgetUnits??null,policyVersion:1})};
}
