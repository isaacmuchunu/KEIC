import {Prisma,Domain,Level} from '@prisma/client';
import {BadRequestException,ConflictException,NotFoundException,ServiceUnavailableException} from '@nestjs/common';
import {IsIn,IsInt,Min,Max} from 'class-validator';
import {Type} from 'class-transformer';
import {createHash} from 'node:crypto';
import {metric,calculate,validateFilters,type Filters,type MetricSpec} from './domain/analytics';
import {canonical} from './domain/import-validation';
import {factInclude,toFact} from './intelligence';
import {forecast,forecastMeasures,forecastMetric,forecastPolicy,type ForecastMeasure} from './domain/forecast';
export class ForecastOptions{
 @IsIn(forecastMeasures) measure:ForecastMeasure;
 @Type(()=>Number) @IsInt() @Min(12) @Max(16) historyYears:number;
}
export interface ForecastQuery extends ForecastOptions{rootId:string;periodId:string;domain:Domain;purpose:string;publicationVersion:number;metric:string;dimensions?:string}
type SchoolScope=(periodId:string)=>Promise<{schools:string[]}>;
const hash=(x:unknown)=>createHash('sha256').update(canonical(x)).digest('hex');
export async function forecastRead(tx:Prisma.TransactionClient,actor:string,assignmentId:string,q:ForecastQuery,scope:SchoolScope){
 const original=metric(q.metric);
 if(!original||original.domain!==q.domain||forecastMetric[q.measure]!==q.metric||!Number.isInteger(q.historyYears)||q.historyYears<12||q.historyYears>16)throw new BadRequestException('Unsupported forecast measure');
 let filters:Filters={};
 try{const x=JSON.parse(q.dimensions??'{}');if(!x||typeof x!=='object'||Array.isArray(x))throw Error();filters=x;validateFilters(original,filters);}catch{throw new BadRequestException('Invalid forecast dimensions');}
 // Project the reported additive measure, never interpret occupancy as normative demand or staffing establishment as an official recommendation.
 const m:MetricSpec={...original,operation:'SUM',numerator:q.measure==='STAFF_REQUIREMENT'?'required':q.measure==='FACILITY_OCCUPANCY'?'occupancy':'count',denominator:undefined,scale:undefined,unit:q.measure==='STAFF_REQUIREMENT'?filters.measureUnit:q.measure==='FACILITY_OCCUPANCY'?'capacity_units':'learners'};
 const anchor=await tx.academicPeriod.findUnique({where:{id:q.periodId}}),now=new Date(),publication=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
 if(!anchor?.code.startsWith('DEMO-')||!publication)throw new NotFoundException();
 if(publication.version!==q.publicationVersion||publication.createdAt>now)throw new ConflictException('Latest available publication required');
 const base={rootId:q.rootId,periodId:q.periodId,domain:q.domain,measure:q.measure,metric:q.metric,metricVersion:m.version,unit:m.unit,dimensions:filters,publicationVersion:publication.version,term:anchor.term,anchorYear:anchor.year,policy:forecastPolicy,synthetic:true,operationalAction:false,validationMode:'RETROSPECTIVE_LATEST_PUBLICATION_NOT_POINT_IN_TIME' as const};
 const unavailable=(reason:string)=>({...base,status:'INSUFFICIENT_DATA' as const,reason,observations:[],projection:null});
 const current=await scope(anchor.id); // Always enforce selected root, even if data is insufficient.
 if(anchor.endsAt>now)return unavailable('PERIOD_NOT_CLOSED');
 const nextEnd=new Date(anchor.endsAt);nextEnd.setUTCFullYear(nextEnd.getUTCFullYear()+1);
 if(nextEnd<=now||await tx.academicPeriod.count({where:{curriculumId:anchor.curriculumId,term:anchor.term,year:{gt:anchor.year},endsAt:{lte:now}}}))return unavailable('ANCHOR_NOT_LATEST_COMPLETED_MATCHED_TERM');
 const periods=await tx.academicPeriod.findMany({where:{curriculumId:anchor.curriculumId,term:anchor.term,year:{gte:anchor.year-q.historyYears+1,lte:anchor.year}},orderBy:[{year:'asc'},{id:'asc'}],take:17});
 if(periods.length!==q.historyYears||periods.at(-1)?.id!==anchor.id||periods.some((p,i)=>!p.code.startsWith('DEMO-')||p.year!==anchor.year-q.historyYears+1+i||+p.endsAt-+p.startsAt!==+anchor.endsAt-+anchor.startsAt||p.endsAt>now||i>0&&p.startsAt<periods[i-1].endsAt))return unavailable('INCOMPLETE_OR_INCOMPATIBLE_MATCHED_TERMS');
 const ids=[...current.schools].sort(),start=periods[0].startsAt;
 if(!ids.length||ids.length>500)return unavailable('EMPTY_OR_EXCESSIVE_COHORT');
 const membership=await tx.institutionJurisdictionMembership.findMany({where:{institutionId:{in:ids},authorityScheme:'DEMO',validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:start}}]},take:1001});
 if(membership.length!==ids.length||new Set(membership.map(x=>x.institutionId)).size!==ids.length||membership.some(x=>x.validFrom>start||x.validUntil&&x.validUntil<=now))return unavailable('CHANGING_HISTORICAL_MEMBERSHIP');
 for(const p of periods){const historical=await scope(p.id);if(canonical([...historical.schools].sort())!==canonical(ids))return unavailable('CHANGING_INSTITUTION_COHORT');}
 let eligible=ids;
 const gradeCode=filters.gradeCode;
 if(gradeCode&&!await tx.gradeReference.findUnique({where:{curriculumId_code:{curriculumId:anchor.curriculumId,code:gradeCode}}}))throw new BadRequestException('Unknown grade');
 const grade=gradeCode?await tx.gradeReference.findUniqueOrThrow({where:{curriculumId_code:{curriculumId:anchor.curriculumId,code:gradeCode}}}):null;
 const level=(grade?.level??filters.level) as Level|undefined;
 if(level){
  if(!['PRE_PRIMARY','PRIMARY','JUNIOR','SENIOR'].includes(level)||grade&&filters.level&&grade.level!==filters.level)throw new BadRequestException('Invalid level');
  const levels=await tx.institutionLevel.findMany({where:{institutionId:{in:ids},level,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:start}}]},take:1001});
  if(levels.length>500||new Set(levels.map(x=>x.institutionId)).size!==levels.length||levels.some(x=>x.validFrom>start||x.validUntil&&x.validUntil<anchor.endsAt))return unavailable('CHANGING_LEVEL_ELIGIBILITY');
  eligible=levels.map(x=>x.institutionId).sort();
 }
 if(!eligible.length)return unavailable('NO_ELIGIBLE_INSTITUTIONS');
 const entries=await tx.publicationEntry.findMany({where:{publicationId:publication.id,fact:{institutionId:{in:eligible},periodId:{in:periods.map(p=>p.id)},domain:q.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:q.domain}}}}}},include:{fact:{include:factInclude}},take:10001});
 if(entries.length>10000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')))return unavailable('SOURCE_OR_SIZE_LIMIT');
 const byPeriod=new Map<string,typeof entries>();for(const e of entries){const list=byPeriod.get(e.fact.periodId)??[];list.push(e);byPeriod.set(e.fact.periodId,list);}
 const observations:{year:number;periodId:string;value:number;factCount:number}[]=[],lineage:string[]=[];
 let support:string|undefined;
 for(const p of periods){
  const local=byPeriod.get(p.id)??[],facts=local.map(e=>toFact(e.fact));
  let r;try{r=calculate(m,facts,eligible,filters,{minimumCoverage:100,minimumCohort:null});}catch{throw new ServiceUnavailableException('Forecast data integrity failure');}
  if(r.status!=='AVAILABLE'||r.value===null||r.missingMeasureRows!==0||r.reportingInstitutions!==eligible.length)return unavailable('MISSING_OR_PARTIAL_PERIOD');
  const usedIds=new Set(r.factIds),used=local.filter(e=>usedIds.has(e.factId));
  const signature=canonical(used.map(e=>canonical([e.fact.institutionId,e.fact.dimensionKey,e.fact.snapshot.batch.sourceId,e.fact.snapshot.batch.contractId])).sort());
  if(support!==undefined&&support!==signature)return unavailable('CHANGING_MEASUREMENT_SUPPORT');support=signature;
  if(used.some(e=>e.fact.snapshot.observedAt<p.startsAt||e.fact.snapshot.observedAt>=p.endsAt||e.fact.snapshot.observedAt>publication.createdAt))return unavailable('INVALID_OBSERVATION_WINDOW');
  const value=Number(r.value);if(!Number.isFinite(value)||value<0||value>1e12)return unavailable('NUMERIC_RANGE');
  observations.push({year:p.year,periodId:p.id,value,factCount:used.length});lineage.push(...r.factIds);
 }
 const result=forecast(observations);
 return {...base,...result,status:result.baselinePassed?'EXPLORATORY_PROJECTION':'BASELINE_NOT_BEATEN',reason:result.baselinePassed?null:'SELECTED_METHOD_UNDERPERFORMED_HOLDOUT_BASELINE',observations,reportingInstitutions:eligible.length,measurementSupportDigest:hash(support),lineageDigest:hash({publication:publication.id,facts:lineage.sort()}),limitations:['Retrospective latest-publication data; historical revision leakage has not been excluded.','Holdout error range is not a calibrated prediction interval.','Stable observed cells do not certify census or measurement-cell completeness.','No staffing, budget or infrastructure action is authorised.']};
}
