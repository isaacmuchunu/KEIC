import {Prisma,Domain} from '@prisma/client';
import {createHash} from 'node:crypto';
import {canonical,dimensions,validatePayload,kindDomain} from './import-validation';
import {advancedProfile,profiles,profileFilters,type ProfileFact} from './advanced-profile';
import {inclusionAnalysis,type InclusiveFilter,type School} from './inclusion-intelligence';
import type {InclusionKind} from './inclusion-catalogue';
import {gradesByLevel,type EducationLevel} from './education-levels';
export const genomeDomains=['LEARNERS','WORKFORCE','LEARNING','INFRASTRUCTURE','ICT'] as const;
export const genomeDigest=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
type Period={id:string;code:string;year:number;term:number;startsAt:string;endsAt:string;curriculumId:string;levels:EducationLevel[];facts:ProfileFact[]};
type Point={periodId:string;value:string|null;status:string;reason:string|null;digest:string|null};
type Series={id:string;domain:Domain;profile:string;label:string;dimensions:Record<string,string>;unit:string;points:Point[]};
const str=(n:number|null)=>n===null?null:new Prisma.Decimal(n).toFixed(6);
function levelForGrade(grade:string){return Object.keys(gradesByLevel).find(l=>gradesByLevel[l as EducationLevel].includes(grade));}
export function schoolGenome(school:School,periods:readonly Period[],domains:readonly Domain[]){
 if(!periods.length||periods.length>6||new Set(periods.map(p=>p.id)).size!==periods.length||new Set(periods.map(p=>p.curriculumId)).size!==1||new Set(domains).size!==domains.length||domains.some(d=>!genomeDomains.includes(d)))throw Error('GENOME_SCOPE');
 const ordered=[...periods].sort((a,b)=>a.startsAt.localeCompare(b.startsAt)||a.id.localeCompare(b.id));
 if(ordered.some((p,i)=>!Number.isFinite(Date.parse(p.startsAt))||!Number.isFinite(Date.parse(p.endsAt))||p.startsAt>=p.endsAt||i>0&&ordered[i-1].endsAt>p.startsAt||p.facts.length>1000||new Set(p.levels).size!==p.levels.length))throw Error('GENOME_PERIOD');
 const series=new Map<string,Series>(),coverage=[] as {periodId:string;domains:{domain:Domain;factCount:number;latestObservation:string|null}[]}[];
 for(const p of ordered){
  const seen=new Set<string>();
  const facts=p.facts.filter(f=>f.kind!=='INCLUSION');
  for(const f of facts){
   if(f.institutionId!==school.id||!domains.includes(kindDomain[f.kind] as Domain)||!f.sourceCode.startsWith('DEMO-')||seen.has(f.logicalKey)||!Number.isFinite(+f.observedAt)||f.observedAt<new Date(p.startsAt)||f.observedAt>=new Date(p.endsAt))throw Error('GENOME_FACT_SCOPE');
   seen.add(f.logicalKey);
   // Decimal fields are represented as Prisma Decimal in typed legacy facts.
   const payload=Object.fromEntries(Object.entries(f.payload).map(([k,v])=>[k,v instanceof Prisma.Decimal?v.toNumber():v]));
   if(validatePayload(f.kind,payload).length)throw Error('GENOME_INVALID_FACT');
  }
  coverage.push({periodId:p.id,domains:domains.map(domain=>{const fs=facts.filter(f=>kindDomain[f.kind]===domain);return {domain,factCount:fs.length,latestObservation:fs.length?new Date(Math.max(...fs.map(f=>+f.observedAt))).toISOString():null};})});
  const put=(domain:Domain,profile:string,key:string,label:string,filters:Record<string,string>,unit:string,value:string|null,status:string,reason:string|null,digest:string)=>{
   const id=genomeDigest([domain,profile,key,filters,unit]);let item=series.get(id);
   if(!item){item={id,domain,profile,label,dimensions:filters,unit,points:[]};series.set(id,item);}
   if(item.points.some(x=>x.periodId===p.id))throw Error('GENOME_DUPLICATE_POINT');
   item.points.push({periodId:p.id,value,status,reason,digest});
  };
  for(const profile of profiles.filter(x=>domains.includes(x.domain))){
   const cohorts=new Map<string,Record<string,string>>();
   if(profile.code==='CONNECTIVITY')cohorts.set('{}',{});
   if(profile.code==='ATTENDANCE'||profile.code==='ENROLMENT_EQUITY')for(const level of p.levels)for(const gradeCode of gradesByLevel[level])cohorts.set(canonical({gradeCode}),{gradeCode});
   for(const f of facts.filter(f=>f.kind===profile.kind)){
    const filters=Object.fromEntries([...profile.required,...profile.optional].filter(k=>f.payload[k]!=null).map(k=>[k,String(f.payload[k])]));
    const valid=profileFilters(profile,filters) as Record<string,string>;
    cohorts.set(canonical(valid),valid);
   }
   for(const f of cohorts.values()){
    const grade=f.gradeCode??f.originGradeCode;
    if(grade&&!p.levels.includes(levelForGrade(grade) as EducationLevel))throw Error('GENOME_LEVEL_MISMATCH');
    const r=advancedProfile(profile,f,[school.id],facts);
    for(const m of r.metrics)put(profile.domain,profile.code,m.key,m.label,f,m.unit,m.value,m.status,m.reason,r.lineageDigest);
   }
  }
  // Pathway facts remain exact combinations and grades. No aggregation of overlapping combinations.
  for(const row of facts.filter(f=>f.kind==='PATHWAY')){
   const f=dimensions('PATHWAY',row.payload) as Record<string,string>,d=genomeDigest([row.id,f]);
   if(!p.levels.includes(f.recordType==='DEMAND'?'JUNIOR':'SENIOR'))throw Error('GENOME_PATHWAY_LEVEL');
   const fields=f.recordType==='DEMAND'?['demand','confirmed','unresolved']:['capacity','enrolled'];
   for(const k of fields)put('LEARNERS','PATHWAY',k,k==='demand'?'First-choice demand':k==='confirmed'?'Confirmed placement':k==='unresolved'?'Unresolved placement':k==='capacity'?'Combination seat capacity':'Combination enrolment',f,'learners',str(Number(row.payload[k])),'AVAILABLE',null,d);
   // Resource-specific pathway cells only if the matching separate domain is authorised.
   for(const [domain,required,available,label] of [['WORKFORCE','teacherRequired','teacherDeployed','Teacher allocation gap'],['INFRASTRUCTURE','roomRequired','roomReady','Room readiness gap']] as const){
    if(domains.includes(domain)&&row.payload[required]!=null&&row.payload[available]!=null)put(domain,'PATHWAY',required,label,f,'units',str(Math.max(Number(row.payload[required])-Number(row.payload[available]),0)),'AVAILABLE',null,d);
   }
  }
  for(const row of facts.filter(f=>['INCLUSION_ACCESS','INCLUSION_DEVICE','INCLUSION_STAFF'].includes(f.kind))){
   const kind=row.kind as InclusionKind,filters=dimensions(kind,row.payload) as InclusiveFilter;
   const r=inclusionAnalysis({kind,filters,schools:[school],facts:[{id:row.id,institutionId:school.id,payload:row.payload}],allowSchoolResources:false,page:0});
   for(const [k,v] of Object.entries(r.counts))put(kindDomain[kind] as Domain,kind,k,k,filters as Record<string,string>,'units',str(v),r.quality.status,null,r.lineageDigest);
   put(kindDomain[kind] as Domain,kind,'gap','Local resource gap',filters as Record<string,string>,'units',str(r.localGap),r.quality.status,null,r.lineageDigest);
  }
 }
 if(series.size>2000)throw Error('GENOME_SERIES_LIMIT');
 const timeline=[...series.values()].sort((a,b)=>a.domain.localeCompare(b.domain)||a.profile.localeCompare(b.profile)||a.id.localeCompare(b.id)).map(s=>{
  const points=ordered.map(p=>s.points.find(x=>x.periodId===p.id)??{periodId:p.id,value:null,status:'UNAVAILABLE',reason:'NO_COMPARABLE_OBSERVATION',digest:null});
  const last=points.at(-1)!,current=ordered.at(-1)!;
  let baselineIndex=-1;for(let i=ordered.length-2;i>=0;i--)if(ordered[i].term===current.term&&ordered[i].year<current.year){baselineIndex=i;break;}
  const prior=baselineIndex>=0?points[baselineIndex]:null;
  const change=last.status==='AVAILABLE'&&last.value!==null&&prior?.status==='AVAILABLE'&&prior.value!==null?new Prisma.Decimal(last.value).minus(prior.value).toFixed(6):null;
  return {...s,points,matchedTermChange:change===null?null:{baselinePeriodId:prior!.periodId,value:change,unit:s.unit==='percent'?'percentage_points':s.unit}};
 });
 const periodInfo=ordered.map(({facts,...p})=>p);
 return {school,periods:periodInfo,domains,coverage,series:timeline,lineageDigest:genomeDigest({version:1,schoolId:school.id,domains:[...domains].sort(),periods:periodInfo,series:timeline,coverage})};
}
