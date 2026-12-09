import {Prisma,Domain} from '@prisma/client';
import {calculate,metric,validateFilters,type AnalyticalFact,type Filters} from './analytics';
import {educationLevels,gradeMatchesLevel,regularGrades,sneStages} from './education-levels';
import type {Kind} from './import-validation';
import {canonical} from './import-validation';
import {createHash} from 'node:crypto';

type Measure={key:string;label:string;metric:string;sexCode?:'M'|'F'|'UNKNOWN'};
type Profile={code:string;domain:Domain;kind:Kind;title:string;required:readonly string[];optional:readonly string[];measures:readonly Measure[]};
const m=(code:string,label:string):Measure=>({key:code,label,metric:code});
export const profiles:readonly Profile[]=[
 {code:'ENROLMENT_EQUITY',domain:'LEARNERS',kind:'ENROLMENT',title:'Enrolment and sex-disaggregated participation',required:['gradeCode'],optional:[],measures:[m('reported_enrolment','Reported enrolment'),{key:'male',label:'Reported boys',metric:'reported_enrolment',sexCode:'M'},{key:'female',label:'Reported girls',metric:'reported_enrolment',sexCode:'F'},{key:'unknown',label:'Sex not reported',metric:'reported_enrolment',sexCode:'UNKNOWN'}]},
 {code:'ATTENDANCE',domain:'LEARNERS',kind:'ATTENDANCE',title:'Learner attendance',required:['gradeCode'],optional:[],measures:[m('attendance_rate','Attendance rate')]},
 {code:'TRANSITION',domain:'LEARNERS',kind:'TRANSITION',title:'Cohort transition and unresolved cases',required:['originGradeCode','destinationLevel'],optional:[],measures:[m('transition_rate','Confirmed transition'),m('unresolved_transition_rate','Unresolved transition')]},
 {code:'WORKFORCE',domain:'WORKFORCE',kind:'WORKFORCE',title:'Teacher establishment and deployment',required:['staffCategory','measureUnit'],optional:['learningAreaCode'],measures:[m('teacher_coverage','Teacher coverage'),m('teacher_shortage','Local staffing deficits'),m('teacher_surplus','Local staffing surpluses')]},
 {code:'LEARNING',domain:'LEARNING',kind:'COMPETENCY',title:'Comparable learning attainment',required:['assessmentCode','instrumentVersion','gradeCode','learningAreaCode','competencyCode'],optional:[],measures:[m('competency_attainment','Competency attainment')]},
 {code:'FACILITIES',domain:'INFRASTRUCTURE',kind:'FACILITY',title:'Facility condition and capacity',required:['category'],optional:[],measures:[m('usable_facility_rate','Usable facilities'),m('capacity_utilisation','Capacity utilisation'),m('capacity_deficit','Local capacity deficit')]},
 {code:'DEVICES',domain:'ICT',kind:'ICT_ASSET',title:'Digital device readiness',required:['assetCategory'],optional:[],measures:[m('operational_device_rate','Operational devices'),m('faulty_device_rate','Faulty devices')]},
 {code:'CONNECTIVITY',domain:'ICT',kind:'CONNECTIVITY',title:'Connectivity and observed availability',required:[],optional:[],measures:[m('connectivity_coverage','Connectivity coverage'),m('connectivity_availability','Observed availability')]}
];
export const profileFor=(code:string)=>profiles.find(p=>p.code===code);
const allGrades=[...regularGrades,...sneStages];
export function profileFilters(p:Profile,input:unknown):Filters{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('INVALID_PROFILE_FILTERS');
 const obj=input as Record<string,unknown>,keys=[...p.required,...p.optional];
 if(Object.entries(obj).some(([k,v])=>!keys.includes(k)||typeof v!=='string'||!v.trim()||v!==v.trim()||v.length>100)||p.required.some(k=>!Object.hasOwn(obj,k)))throw Error('INVALID_PROFILE_FILTERS');
 const f=Object.fromEntries(Object.keys(obj).sort().map(k=>[k,obj[k] as string]));
 if((f.gradeCode||f.originGradeCode)&&!allGrades.includes(f.gradeCode??f.originGradeCode)||f.destinationLevel&&!educationLevels.some(l=>l===f.destinationLevel))throw Error('INVALID_ACADEMIC_FILTER');
 for(const measure of p.measures)validateFilters(metric(measure.metric)!,f);
 return f;
}
export type ProfileFact=AnalyticalFact&{sourceCode:string};
const D=(v:Prisma.Decimal.Value)=>new Prisma.Decimal(v);
const fmt=(v:Prisma.Decimal)=>v.toFixed(6);
const digest=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
const policy={minimumCoverage:0,minimumCohort:null};
type Prepared={expected:string[];observed:number;complete:number;facts:ProfileFact[];selected:ProfileFact[];bySchool:Map<string,ProfileFact[]>};
function prepare(p:Profile,f:Filters,schoolIds:readonly string[],facts:readonly ProfileFact[]):Prepared{
 const expected=[...new Set(schoolIds)].sort(),allowed=new Set(expected),seen=new Set<string>();
 if(expected.length!==schoolIds.length||expected.length>5000||facts.length>10000)throw Error('PROFILE_LIMIT');
 const groups=new Map<string,ProfileFact[]>();
 for(const fact of facts){
  if(!allowed.has(fact.institutionId)||!fact.sourceCode.startsWith('DEMO-')||!Number.isFinite(+fact.observedAt))throw Error('FACT_SCOPE');
  if(fact.kind!==p.kind||!Object.entries(f).every(([k,v])=>String(fact.payload[k]??'')===v)||p.kind==='WORKFORCE'&&!f.learningAreaCode&&fact.payload.learningAreaCode!=null)continue;
  if(seen.has(fact.logicalKey))throw Error('DUPLICATE_FACT');seen.add(fact.logicalKey);
  const list=groups.get(fact.institutionId)??[];list.push(fact);groups.set(fact.institutionId,list);
 }
 const selected=[...groups.values()].flat(),bySchool=new Map<string,ProfileFact[]>();
 for(const [id,list] of groups){
  if(p.kind==='ENROLMENT'){
   if(list.length>3||new Set(list.map(x=>x.payload.sexCode)).size!==list.length||list.some(x=>!['M','F','UNKNOWN'].includes(String(x.payload.sexCode))||!gradeMatchesLevel(String(x.payload.level),f.gradeCode)))throw Error('INVALID_ENROLMENT_CELLS');
   // Zero must be explicitly returned for each sex cell. No cross-source or asynchronous census reconstruction.
   if(list.length!==3||new Set(list.map(x=>x.sourceCode)).size!==1||new Set(list.map(x=>+x.observedAt)).size!==1||list.some(x=>x.payload.count==null))continue;
  }else if(list.length!==1)throw Error('AMBIGUOUS_PROFILE_CELL');
  bySchool.set(id,list);
 }
 return {expected,observed:groups.size,complete:bySchool.size,facts:[...bySchool.values()].flat(),selected,bySchool};
}
function quantile(values:Prisma.Decimal[],q:number){
 const i=(values.length-1)*q,lo=Math.floor(i),hi=Math.ceil(i);
 return values[lo].plus(values[hi].minus(values[lo]).mul(i-lo));
}
function summary(p:Profile,f:Filters,x:Prepared){
 return p.measures.map(measure=>{
  const filters=measure.sexCode?{...f,sexCode:measure.sexCode}:f;
  const spec=metric(measure.metric)!;
  const total=calculate(spec,x.facts,x.expected,filters,policy);
  const available=new Set<string>(),values:Prisma.Decimal[]=[];
  for(const id of x.expected){
   const r=calculate(spec,x.bySchool.get(id)??[],[id],filters,policy);
   if(r.status==='AVAILABLE'&&r.value!==null){available.add(id);values.push(D(r.value));}
  }
  values.sort((a,b)=>a.comparedTo(b));
  const distribution=values.length<3?null:{min:fmt(values[0]),q1:fmt(quantile(values,.25)),median:fmt(quantile(values,.5)),q3:fmt(quantile(values,.75)),max:fmt(values[values.length-1])};
  return {key:measure.key,label:measure.label,metric:spec.code,metricVersion:spec.version,unit:total.unit,status:total.status,reason:total.reason,value:total.value,numerator:total.numerator,denominator:total.denominator,reportingInstitutions:total.reportingInstitutions,availableInstitutions:available.size,distribution,available,filters};
 });
}
export function advancedProfile(p:Profile,filters:Filters,schoolIds:readonly string[],facts:readonly ProfileFact[],previous?:{schoolIds:readonly string[];facts:readonly ProfileFact[]}){
 const f=profileFilters(p,filters),current=prepare(p,f,schoolIds,facts),metrics=summary(p,f,current);
 const earlier=previous?prepare(p,f,previous.schoolIds,previous.facts):null;
 const old=earlier?summary(p,f,earlier):null;
 const comparison=earlier&&old?metrics.map((entry,i)=>{
  const ids=[...entry.available].filter(id=>old[i].available.has(id)).sort();
  const spec=metric(entry.metric)!;
  const now=calculate(spec,ids.flatMap(id=>current.bySchool.get(id)??[]),ids,entry.filters,policy);
  const before=calculate(spec,ids.flatMap(id=>earlier.bySchool.get(id)??[]),ids,entry.filters,policy);
  return {key:entry.key,matchedInstitutions:ids.length,before:before.value,after:now.value,absoluteChange:now.value===null||before.value===null?null:fmt(D(now.value).minus(before.value)),changeUnit:entry.unit==='percent'?'percentage_points':entry.unit};
 }):null;
 const sexComposition=p.code==='ENROLMENT_EQUITY'&&metrics[0].value!==null&&metrics.slice(1).every(m=>m.value!==null)?(()=>{
  const male=D(metrics[1].value!),female=D(metrics[2].value!),unknown=D(metrics[3].value!),known=male.plus(female);
  return {male:fmt(male),female:fmt(female),unknown:fmt(unknown),femaleShareKnownPercent:known.gt(0)?fmt(female.mul(100).div(known)):null,femaleToMaleRatio:male.gt(0)?fmt(female.div(male)):null};
 })():null;
 return {profile:p.code,title:p.title,definitionVersion:1,filters:f,quality:{eligibleInstitutions:current.expected.length,observedInstitutions:current.observed,eligibleCellsPresent:current.complete,missingInstitutions:current.expected.length-current.observed,excludedIncompleteInstitutions:current.observed-current.complete},metrics:metrics.map(({available,filters,...row})=>row),sexComposition,comparison,lineageDigest:digest({profile:p.code,definitionVersion:1,filters:f,schoolIds:current.expected,facts:current.selected.map(x=>x.id).sort(),previous:earlier?{schoolIds:earlier.expected,facts:earlier.selected.map(x=>x.id).sort()}:null})};
}
