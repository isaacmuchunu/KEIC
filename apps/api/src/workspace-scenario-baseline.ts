import {Prisma,Domain,Level} from '@prisma/client';
import {BadRequestException,ConflictException,NotFoundException,ServiceUnavailableException} from '@nestjs/common';
import {createHash} from 'node:crypto';
import {canonical} from './domain/import-validation';
import {metric,calculate,validateFilters,type Filters,type MetricSpec} from './domain/analytics';
import {factInclude,toFact} from './intelligence';
import {modeMetric,scenarioPolicy,type Mode,type Baseline} from './domain/scenario';
export interface BaselineQuery{rootId:string;periodId:string;domain:Domain;purpose:string;publicationVersion:number;metric:string;dimensions?:string;mode:Mode}
export const digest=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
export async function loadScenarioBaseline(tx:Prisma.TransactionClient,q:BaselineQuery,schoolIds:string[]):Promise<Baseline>{
 const m=metric(q.metric);
 if(!m||m.domain!==q.domain||modeMetric[q.mode]!==q.metric)throw new BadRequestException('Unsupported scenario target');
 let f:Filters={};try{const x=JSON.parse(q.dimensions??'{}');if(!x||typeof x!=='object'||Array.isArray(x))throw Error();f=x;validateFilters(m,f);if(q.mode==='STAFFING'&&(f.measureUnit!=='HEADCOUNT'||f.learningAreaCode))throw Error();}catch{throw new BadRequestException('Invalid dimensions; transfers require whole-category HEADCOUNT');}
 const now=new Date(),period=await tx.academicPeriod.findUnique({where:{id:q.periodId}}),pub=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
 if(!period?.code.startsWith('DEMO-')||!pub)throw new NotFoundException();
 if(pub.version!==q.publicationVersion||pub.createdAt>now)throw new ConflictException('Latest synthetic publication required');
 if(!schoolIds.length||schoolIds.length>500)throw new ServiceUnavailableException('Scenario cohort limit (500 institutions)');
 const members=await tx.institutionJurisdictionMembership.findMany({where:{institutionId:{in:schoolIds},authorityScheme:'DEMO',validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]},take:1001});
 if(members.length!==schoolIds.length||new Set(members.map(x=>x.institutionId)).size!==schoolIds.length||members.some(x=>x.validFrom>period.startsAt||x.validUntil&&x.validUntil<=now))throw new ConflictException('Changing institutional membership');
 let eligible=schoolIds;
 const grade=f.gradeCode?await tx.gradeReference.findUnique({where:{curriculumId_code:{curriculumId:period.curriculumId,code:f.gradeCode}}}):null;
 if(f.gradeCode&&!grade)throw new BadRequestException('Unknown grade');
 const level=(grade?.level??f.level) as Level|undefined;
 if(level){
  if(!['PRE_PRIMARY','PRIMARY','JUNIOR','SENIOR','SNE'].includes(level)||grade&&f.level&&grade.level!==f.level)throw new BadRequestException('Incompatible level');
  const levels=await tx.institutionLevel.findMany({where:{institutionId:{in:schoolIds},level,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]},take:1001});
  if(levels.length>500||new Set(levels.map(x=>x.institutionId)).size!==levels.length||levels.some(x=>x.validFrom>period.startsAt||x.validUntil&&x.validUntil<=now))throw new ConflictException('Changing level eligibility');
  eligible=levels.map(x=>x.institutionId);
 }
 if(!eligible.length)throw new ConflictException('No eligible institutions');
 const schools=await tx.institution.findMany({where:{id:{in:eligible},code:{startsWith:'DEMO-'}},select:{id:true,code:true,name:true},orderBy:[{code:'asc'},{id:'asc'}]});
 if(schools.length!==eligible.length)throw new NotFoundException();
 const entries=await tx.publicationEntry.findMany({where:{publicationId:pub.id,fact:{institutionId:{in:eligible},periodId:period.id,domain:q.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:q.domain}}}}}},include:{fact:{include:factInclude}},take:10001});
 if(entries.length>10000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')))throw new ServiceUnavailableException('Fact limit or source eligibility');
 const bySchool=new Map<string,typeof entries>();for(const e of entries){const list=bySchool.get(e.fact.institutionId)??[];list.push(e);bySchool.set(e.fact.institutionId,list);}
 const spec=(numerator:string):MetricSpec=>({...m,operation:'SUM',numerator,denominator:undefined,scale:undefined});
 const ids:string[]=[];
 const rows=schools.map(s=>{
  const local=bySchool.get(s.id)??[],facts=local.map(e=>toFact(e.fact));
  const read=(field:string)=>{const r=calculate(spec(field),facts,[s.id],f,{minimumCoverage:100,minimumCohort:null});const v=Number(r.value);if(r.status!=='AVAILABLE'||r.value===null||r.missingMeasureRows||!Number.isSafeInteger(v)||v<0||v>1e9)throw new ConflictException('Incomplete or invalid baseline');return {value:v,ids:r.factIds};};
  const demand=read(q.mode==='ENROLMENT'?'count':q.mode==='STAFFING'?'required':'occupancy');
  const resource=q.mode==='ENROLMENT'?null:read(q.mode==='STAFFING'?'deployed':'capacity');
  if(resource&&canonical(resource.ids)!==canonical(demand.ids))throw new ConflictException('Mismatched resource and demand cells');
  const used=new Set(demand.ids);ids.push(...demand.ids);
  if(local.filter(e=>used.has(e.factId)).some(e=>{const snap=e.fact.snapshot,age=(+now-+snap.observedAt)/3600000,h=snap.batch.source.refreshHours;return snap.observedAt<period.startsAt||snap.observedAt>=period.endsAt||snap.observedAt>pub.createdAt||h===null||age<0||age>h;}))throw new ConflictException('Stale or invalid baseline evidence');
  return {...s,demand:demand.value,resource:resource?.value??null};
 });
 return {rootId:q.rootId,periodId:q.periodId,domain:q.domain,publicationVersion:pub.version,metric:q.metric,dimensions:canonical(f),mode:q.mode,unit:q.mode==='ENROLMENT'?'learners':q.mode==='STAFFING'?'headcount':'capacity_units',schools:rows,lineageDigest:digest({publication:pub.id,facts:ids.sort()}),policyVersion:scenarioPolicy};
}
