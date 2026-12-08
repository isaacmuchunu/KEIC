import {Prisma} from '@prisma/client';
import {AnalyticalFact,calculate,metric} from './analytics';
const D=(v:Prisma.Decimal.Value)=>new Prisma.Decimal(v);
const fmt=(v:Prisma.Decimal)=>v.toFixed(6);
export type ExpectedCell={gradeCode:string;level:string;sexCode:string};
export function completeness(facts:readonly AnalyticalFact[],expected:readonly ExpectedCell[]){
 const key=(p:{gradeCode:unknown;level:unknown;sexCode:unknown})=>JSON.stringify([p.level,p.gradeCode,p.sexCode]);
 const wanted=new Set(expected.map(key)),observed=new Set<string>(),unexpected=new Set<string>();
 if(wanted.size!==expected.length)throw Error('DUPLICATE_EXPECTATION');
 for(const f of facts.filter(x=>x.kind==='ENROLMENT')){
  const k=key({gradeCode:f.payload.gradeCode,level:f.payload.level,sexCode:f.payload.sexCode});
  if(observed.has(k)||unexpected.has(k))throw Error('DUPLICATE_CELL');
  if(wanted.has(k))observed.add(k);else unexpected.add(k);
 }
 return {expectedCells:wanted.size,reportedCells:observed.size,missingCells:expected.filter(c=>!observed.has(key(c))),unexpectedCells:[...unexpected].sort(),coveragePercent:wanted.size?fmt(D(observed.size).mul(100).div(wanted.size)):null,complete:wanted.size>0&&observed.size===wanted.size&&unexpected.size===0,policy:'DRAFT_SYNTHETIC_EXPECTED_GRADE_SEX'};
}
export type CrossMetric='learner_teacher_ratio'|'learner_device_ratio'|'learner_capacity_ratio';
export const crossDomains={learner_teacher_ratio:'WORKFORCE',learner_device_ratio:'ICT',learner_capacity_ratio:'INFRASTRUCTURE'} as const;
export function resourceRatio(code:CrossMetric,facts:readonly AnalyticalFact[],institutionId:string,expected:readonly ExpectedCell[],category:string,maxSkewDays:number){
 if(!Number.isInteger(maxSkewDays)||maxSkewDays<0||maxSkewDays>366||!category.trim())throw Error('INVALID_POLICY');
 if(facts.some(f=>f.institutionId!==institutionId))throw Error('OUT_OF_SCOPE');
 const cells=completeness(facts,expected);
 const enrolment=calculate(metric('reported_enrolment')!,facts,[institutionId],{},{minimumCoverage:0,minimumCohort:null});
 const rows=facts.filter(f=>code==='learner_teacher_ratio'?f.kind==='WORKFORCE'&&f.payload.staffCategory===category&&f.payload.measureUnit==='HEADCOUNT'&&f.payload.learningAreaCode==null:code==='learner_device_ratio'?f.kind==='ICT_ASSET'&&f.payload.assetCategory===category:f.kind==='FACILITY'&&f.payload.category===category);
 const field=code==='learner_teacher_ratio'?'deployed':code==='learner_device_ratio'?'operational':'capacity';
 const empty=(reason:string)=>({code,version:1,status:'UNAVAILABLE' as const,reason,value:null,numerator:null,denominator:null,factIds:[] as string[],observationSkewDays:null,completeness:cells});
 if(!cells.complete||enrolment.value===null)return empty('INCOMPLETE_ENROLMENT_CELLS');
 if(rows.length!==1||rows[0].payload[field]==null)return empty('MISSING_OR_AMBIGUOUS_RESOURCE');
 const resource=rows[0].payload[field];if(typeof resource==='boolean')throw Error('INVALID_RESOURCE');
 const denom=D(resource!);if(!denom.isFinite()||denom.lt(0))throw Error('INVALID_RESOURCE');
 const times=[Date.parse(enrolment.oldestObservation!),Date.parse(enrolment.latestObservation!),+rows[0].observedAt];
 if(times.some(t=>!Number.isFinite(t)))throw Error('INVALID_OBSERVATION');
 const skew=(Math.max(...times)-Math.min(...times))/86400000;
 if(skew>maxSkewDays)return empty('OBSERVATION_WINDOW_MISMATCH');
 if(denom.isZero())return empty('ZERO_RESOURCE_DENOMINATOR');
 return {code,version:1,status:'AVAILABLE' as const,reason:null,value:fmt(D(enrolment.value).div(denom)),numerator:enrolment.value,denominator:fmt(denom),factIds:[...enrolment.factIds,rows[0].id].sort(),observationSkewDays:skew,completeness:cells};
}
export interface Comparable {value:string|null;numerator:string|null;denominator:string|null;status:string}
export function change(before:Comparable,after:Comparable,ratioScale?:number){
 const unavailable={status:'UNAVAILABLE',reason:'INCOMPLETE_OR_UNAVAILABLE_INPUT',absoluteChange:null,relativeChangePercent:null,numeratorEffect:null,denominatorEffect:null};
 if(before.status!=='AVAILABLE'||after.status!=='AVAILABLE'||before.value===null||after.value===null)return unavailable;
 const a=D(before.value),b=D(after.value),delta=b.minus(a);
 let numeratorEffect:string|null=null,denominatorEffect:string|null=null;
 if(ratioScale!==undefined&&before.numerator!==null&&after.numerator!==null&&before.denominator!==null&&after.denominator!==null){
  const n0=D(before.numerator),n1=D(after.numerator),d0=D(before.denominator),d1=D(after.denominator);
  if(d0.gt(0)&&d1.gt(0)){
   // Symmetric two-order decomposition (Shapley attribution), not causal inference.
   numeratorEffect=fmt(n1.minus(n0).mul(D(1).div(d0).plus(D(1).div(d1))).mul(ratioScale).div(2));
   denominatorEffect=fmt(n0.plus(n1).mul(D(1).div(d1).minus(D(1).div(d0))).mul(ratioScale).div(2));
  }
 }
 return {status:'AVAILABLE',reason:null,absoluteChange:fmt(delta),relativeChangePercent:a.isZero()?null:fmt(delta.mul(100).div(a)),numeratorEffect,denominatorEffect};
}
export function freshness(observedAt:Date,asOf:Date,refreshHours:number|null){
 if(!Number.isFinite(+observedAt)||!Number.isFinite(+asOf)||observedAt>asOf)return {status:'INVALID_OBSERVATION',ageHours:null};
 const age=(+asOf-+observedAt)/3600000;
 return {status:refreshHours==null?'NO_REFRESH_EXPECTATION':age>refreshHours?'STALE':'CURRENT',ageHours:age};
}
