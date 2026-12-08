import {Controller,Post,Body,Req,UseGuards,Injectable,ForbiddenException,NotFoundException,BadRequestException,ConflictException} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Prisma,Domain} from '@prisma/client';
import {IsUUID,IsEnum,IsString,Length,IsInt,Min,Max,IsIn,IsOptional,IsArray,ArrayMinSize,ArrayMaxSize,ValidateNested} from 'class-validator';
import {Type} from 'class-transformer';
import {PrismaService} from './prisma.service';
import {AuthGuard,ActorRequest} from './auth';
import {metric,calculate,validateFilters,Filters} from './domain/analytics';
import {factInclude,toFact} from './intelligence';
import {canonical} from './domain/import-validation';
import {screen,corroborate,policy,Direction} from './domain/anomaly';
class Base{
 @IsUUID() institutionId:string;
 @IsUUID() periodId:string;
 @IsInt() @Min(1) @Max(2147483647) publicationVersion:number;
 @IsString() @Length(1,80) purpose:string;
 @IsInt() @Min(6) @Max(12) baselineYears:number;
}
class Signal{
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) metric:string;
 @IsIn(['LOWER','HIGHER']) direction:Direction;
 @IsOptional() @IsString() @Length(2,2000) dimensions?:string;
}
class AnomalyRequest extends Base{
 @ValidateNested() @Type(()=>Signal) signal:Signal;
}
class CorrelationRequest extends Base{
 @IsArray() @ArrayMinSize(2) @ArrayMaxSize(5) @ValidateNested({each:true}) @Type(()=>Signal) signals:Signal[];
}
@Injectable()
export class AnomalyService{
 constructor(private db:PrismaService){}
 private async run<T>(actor:string,fn:(tx:Prisma.TransactionClient)=>Promise<T>){
  if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.KEIC_SYNTHETIC_PUBLICATION!=='true'||process.env.KEIC_SYNTHETIC_RISK!=='true')throw new ForbiddenException('Synthetic exploratory screening only');
  return this.db.$transaction(async tx=>{await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;return fn(tx);},{isolationLevel:'RepeatableRead',timeout:60000});
 }
 private async authorised(tx:Prisma.TransactionClient,actor:string,q:Base,domain:Domain){
  const now=new Date();
  const aa=await tx.roleAssignment.findMany({where:{principalId:actor,principal:{active:true},institutionId:q.institutionId,jurisdictionId:null,authorityScheme:'DEMO',revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],role:{permissions:{some:{permission:{code:'risk:screen'}}}},entitlements:{some:{domain,purpose:q.purpose,sensitivity:'INTERNAL'}}},include:{organisation:true,role:true,receivedDelegations:true}});
  if(!aa.some(a=>a.organisation.code.startsWith('DEMO-')&&a.role.organisationId===a.organisationId&&!a.receivedDelegations.length))throw new NotFoundException();
 }
 private async load(tx:Prisma.TransactionClient,actor:string,q:Base,s:Signal){
  await this.authorised(tx,actor,q,s.domain);
  const m=metric(s.metric);
  if(!m||m.domain!==s.domain||m.code==='reported_enrolment'||!['LOWER','HIGHER'].includes(s.direction))throw new BadRequestException('Unsupported screening metric');
  let filters:Filters={};
  try{if(s.dimensions){const v=JSON.parse(s.dimensions);if(!v||Array.isArray(v)||typeof v!=='object')throw Error();filters=v;}validateFilters(m,filters);if(m.kind==='ATTENDANCE'&&!filters.gradeCode)throw Error();}catch{throw new BadRequestException('Invalid screening dimensions');}
  const school=await tx.institution.findUnique({where:{id:q.institutionId}}),current=await tx.academicPeriod.findUnique({where:{id:q.periodId}}),pub=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}});
  if(!school?.code.startsWith('DEMO-')||!current?.code.startsWith('DEMO-')||!pub?.synthetic)throw new NotFoundException();
  const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
  if(latest?.id!==pub.id)throw new ConflictException('Latest publication required');
  const base={domain:s.domain,metric:s.metric,direction:s.direction,dimensions:filters,policyVersion:policy.version};
  const unavailable=(reason:string,baselineCount=0)=>({...base,status:'INSUFFICIENT_DATA',reason,baselineCount,flagged:false,observations:[]});
  if(!Number.isSafeInteger(q.baselineYears)||q.baselineYears<6||q.baselineYears>12)throw new BadRequestException('Invalid baseline length');
  // Select every expected matched-term year, not a caller-chosen subset or publication corrections.
  const periods=await tx.academicPeriod.findMany({where:{curriculumId:current.curriculumId,term:current.term,year:{gte:current.year-q.baselineYears,lte:current.year}},orderBy:{year:'asc'}});
  if(periods.length!==q.baselineYears+1||periods.some((p,i)=>p.year!==current.year-q.baselineYears+i||!p.code.startsWith('DEMO-')||+p.endsAt-+p.startsAt!==+current.endsAt-+current.startsAt)||periods.at(-1)?.id!==current.id||periods.some((p,i)=>i>0&&p.startsAt<periods[i-1].endsAt))return unavailable('INCOMPLETE_OR_INCOMPATIBLE_MATCHED_TERMS');
  const from=periods[0].startsAt,now=new Date();
  if(current.startsAt>now)return unavailable('FUTURE_PERIOD');
  const memberships=await tx.institutionJurisdictionMembership.findMany({where:{institutionId:school.id,authorityScheme:'DEMO',validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:from}}]}});
  if(memberships.length!==1||memberships[0].validFrom>from||memberships[0].validUntil&&memberships[0].validUntil<=now)return unavailable('CHANGING_HISTORICAL_MEMBERSHIP');
  const entries=await tx.publicationEntry.findMany({where:{publicationId:pub.id,fact:{institutionId:school.id,periodId:{in:periods.map(p=>p.id)},domain:s.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:s.domain}}}}}},include:{fact:{include:factInclude}},take:10001});
  if(entries.length>10000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')))return unavailable('SOURCE_OR_SIZE_LIMIT');
  const observations:{periodId:string;year:number;value:string;factIds:string[]}[]=[];
  let support:string|undefined;
  for(const p of periods){
   const local=entries.filter(e=>e.fact.periodId===p.id);
   const facts=local.map(e=>toFact(e.fact));
   const r=calculate(m,facts,[school.id],filters,{minimumCoverage:100,minimumCohort:null});
   if(r.status!=='AVAILABLE'||r.value===null||r.missingMeasureRows!==0)return unavailable('MISSING_OR_PARTIAL_PERIOD',observations.length);
   const used=local.filter(e=>r.factIds.includes(e.fact.id));
   const grain=canonical(facts.filter(f=>r.factIds.includes(f.id)).map(f=>canonical(m.dimensions.map(k=>f.payload[k]??null))).sort());
   // Same contributing source and contract version per dimension, not just same count.
   const provenance=canonical(used.map(e=>canonical([e.fact.snapshot.batch.sourceId,e.fact.snapshot.batch.contractId,e.fact.dimensionKey])).sort());
   const signature=grain+'|'+provenance;
   if(support!==undefined&&support!==signature)return unavailable('CHANGING_MEASUREMENT_SUPPORT',observations.length);
   support=signature;
   if(used.some(e=>e.fact.snapshot.observedAt<p.startsAt||e.fact.snapshot.observedAt>=p.endsAt||e.fact.snapshot.observedAt>now))return unavailable('INVALID_OBSERVATION_WINDOW',observations.length);
   // Historical observations are intentionally old; only target-period observations must be current.
   if(p.id===current.id&&used.some(e=>{const h=e.fact.snapshot.batch.source.refreshHours;return h===null||(+now-+e.fact.snapshot.observedAt)/3600000>h;}))return unavailable('STALE_TARGET_EVIDENCE',observations.length);
   observations.push({periodId:p.id,year:p.year,value:r.value,factIds:r.factIds});
  }
  const values=observations.map(o=>Number(o.value));
  if(values.some(v=>!Number.isFinite(v)||Math.abs(v)>1e12))return unavailable('NUMERIC_RANGE');
  const result=screen(values.slice(0,-1),values.at(-1)!,s.direction);
  return {...base,...result,flagged:'flagged' in result&&result.flagged===true,observations};
 }
 async anomaly(actor:string,q:AnomalyRequest){return this.run(actor,async tx=>{
  if(!q.signal)throw new BadRequestException('Signal required');
  const result=await this.load(tx,actor,q,q.signal);
  await tx.auditEvent.create({data:{actor,action:'risk.anomaly.screened',target:q.institutionId,detail:{metric:q.signal.metric,periodId:q.periodId,publicationVersion:q.publicationVersion,purpose:q.purpose,status:result.status,policyVersion:policy.version}}});
  return {...result,synthetic:true,operationalAction:false,policy,publicationVersion:q.publicationVersion};
 });}
 async correlation(actor:string,q:CorrelationRequest){return this.run(actor,async tx=>{
  if(!Array.isArray(q.signals)||q.signals.length<2||q.signals.length>5||new Set(q.signals.map(s=>s.domain)).size!==q.signals.length)throw new BadRequestException('Select two to five distinct domains');
  // No partial responses if any domain is unauthorized.
  const results=[];for(const s of q.signals)results.push(await this.load(tx,actor,q,s));
  const combined=corroborate(results);
  await tx.auditEvent.create({data:{actor,action:'risk.correlation.screened',target:q.institutionId,detail:{domains:q.signals.map(s=>s.domain),periodId:q.periodId,publicationVersion:q.publicationVersion,purpose:q.purpose,status:combined.status,policyVersion:policy.version}}});
  return {...combined,signals:results,synthetic:true,operationalAction:false,policy,publicationVersion:q.publicationVersion};
 });}
}
@ApiTags('risk-screening') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('risk')
export class AnomalyController{
 constructor(private service:AnomalyService){}
 @Post('anomalies') anomaly(@Req() r:ActorRequest,@Body() q:AnomalyRequest){return this.service.anomaly(r.actor,q);}
 @Post('correlations') correlation(@Req() r:ActorRequest,@Body() q:CorrelationRequest){return this.service.correlation(r.actor,q);}
}
