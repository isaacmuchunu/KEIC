import {AnalyticalFact,Filters,MetricSpec,metrics,validateFilters} from './analytics';
import {canonical} from './import-validation';
export interface CalculationPlan {metric:MetricSpec;filters:Filters;dimensionKey:string}
/** Bounded, deterministic dependency expansion; no Cartesian product of unrelated dimensions. */
export function plansFor(facts:readonly AnalyticalFact[]):CalculationPlan[]{
 const plans=new Map<string,CalculationPlan>();
 for(const m of metrics){
  for(const f of facts){
   if(f.kind!==m.kind)continue;
   const candidates:Record<string,string>[]=[];
   if(m.kind==='ENROLMENT'){
    candidates.push({});
    const {level,gradeCode,sexCode}=f.payload;
    if(typeof level==='string')candidates.push({level});
    if(typeof gradeCode==='string')candidates.push({gradeCode});
    if(typeof sexCode==='string')candidates.push({sexCode});
   }
   if(m.kind==='ATTENDANCE')candidates.push({});
   const exact:Record<string,string>={};
   for(const key of m.dimensions){const v=f.payload[key];if(typeof v==='string')exact[key]=v;}
   candidates.push(exact);
   for(const filters of candidates){
    validateFilters(m,filters);
    const dimensionKey=canonical(filters),key=m.code+':'+dimensionKey;
    plans.set(key,{metric:m,filters,dimensionKey});
    if(plans.size>5000)throw Error('PLAN_LIMIT');
   }
  }
 }
 return [...plans.values()].sort((a,b)=>(a.metric.code+':'+a.dimensionKey).localeCompare(b.metric.code+':'+b.dimensionKey,'en'));
}
export const retryDelayMs=(attempt:number)=>Math.min(300000,1000*2**Math.max(0,Math.min(20,attempt-1)));
