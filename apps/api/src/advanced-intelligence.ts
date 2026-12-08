import {Controller,Get,Query,Req,UseGuards,Injectable,ForbiddenException,NotFoundException,BadRequestException,ServiceUnavailableException} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Domain,Prisma} from '@prisma/client';
import {IsUUID,IsString,Length,IsInt,Min,Max,IsIn,IsEnum,IsOptional} from 'class-validator';
import {Type} from 'class-transformer';
import {AuthGuard,ActorRequest,AccessService} from './auth';
import {PrismaService} from './prisma.service';
import {factInclude,toFact} from './intelligence';
import {calculate,metric,validateFilters,Filters} from './domain/analytics';
import {completeness,resourceRatio,CrossMetric,crossDomains,change,freshness} from './domain/cross-domain';
class Scope {
 @IsUUID() institutionId:string;
 @IsUUID() periodId:string;
 @IsString() @Length(1,80) purpose:string;
 @Type(()=>Number) @IsInt() @Min(1) @Max(2147483647) publicationVersion:number;
}
class ResourceQuery extends Scope{
 @IsIn(Object.keys(crossDomains)) metric:CrossMetric;
 @IsString() @Length(1,100) category:string;
}
class CompareQuery extends Scope {
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) metric:string;
 @IsOptional() @IsString() @Length(2,2000) dimensions?:string;
 @Type(()=>Number) @IsInt() @Min(1) @Max(2147483647) baselineVersion:number;
 @IsUUID() baselinePeriodId:string;
}
@Injectable()
export class AdvancedIntelligenceService{
 constructor(private db:PrismaService,private access:AccessService){}
 private async run<T>(actor:string,fn:(tx:Prisma.TransactionClient)=>Promise<T>){
  if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.KEIC_SYNTHETIC_PUBLICATION!=='true')throw new ForbiddenException('Synthetic analytics only');
  return this.db.$transaction(async tx=>{await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;return fn(tx);},{isolationLevel:'RepeatableRead',timeout:30000});
 }
 private async load(tx:Prisma.TransactionClient,actor:string,q:Scope,domains:Domain[]){
  // Require direct, active synthetic institutional entitlements for every dependency.
  const now=new Date();
  for(const domain of domains){
   const aa=await tx.roleAssignment.findMany({where:{principalId:actor,principal:{active:true},institutionId:q.institutionId,jurisdictionId:null,revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],role:{permissions:{some:{permission:{code:'indicator:read'}}}},entitlements:{some:{domain,purpose:q.purpose,sensitivity:'INTERNAL'}}},include:{organisation:true,role:true,receivedDelegations:true}});
   if(!aa.some(a=>a.role.organisationId===a.organisationId&&a.organisation.code.startsWith('DEMO-')&&!a.receivedDelegations.length))throw new NotFoundException();
   const scope=await this.access.resolve(actor,domain,'indicator:read',q.purpose,'INTERNAL',tx);if(!scope.institutionIds.includes(q.institutionId))throw new NotFoundException();
  }
  const school=await tx.institution.findUnique({where:{id:q.institutionId}}),period=await tx.academicPeriod.findUnique({where:{id:q.periodId}}),pub=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}});
  if(!school?.code.startsWith('DEMO-')||!period?.code.startsWith('DEMO-')||!pub?.synthetic)throw new NotFoundException();
  const entries=await tx.publicationEntry.findMany({where:{publicationId:pub.id,fact:{institutionId:school.id,periodId:period.id,domain:{in:domains},state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose}}}}}},include:{fact:{include:factInclude}},take:10001});
  if(entries.length>10000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')||!e.fact.snapshot.batch.source.domains.includes(e.fact.domain)))throw new ServiceUnavailableException('Fact limit or source eligibility');
  const facts=entries.map(e=>toFact(e.fact));
  // A historical period with changing offered levels is not safely comparable.
  const levels=await tx.institutionLevel.findMany({where:{institutionId:school.id,validFrom:{lt:period.endsAt},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]}});
  const stable=levels.every(l=>l.validFrom<=period.startsAt&&(!l.validUntil||l.validUntil>=period.endsAt));
  const grades=stable?await tx.gradeReference.findMany({where:{curriculumId:period.curriculumId,level:{in:levels.map(l=>l.level)}}}):[];
  // Demo-only contract: one M and F cell per offered grade; UNKNOWN must be separately reconciled.
  const expected=grades.flatMap(g=>['M','F'].map(sexCode=>({gradeCode:g.code,level:g.level,sexCode})));
  return {facts,expected,period,pub,entries};
 }
 private async audit(tx:Prisma.TransactionClient,actor:string,q:Scope,action:string,detail:Prisma.InputJsonObject){await tx.auditEvent.create({data:{actor,action,target:q.institutionId,detail:{...detail,periodId:q.periodId,publicationVersion:q.publicationVersion,purpose:q.purpose}}});}
 async coverage(actor:string,q:Scope){return this.run(actor,async tx=>{
  const a=await this.load(tx,actor,q,['LEARNERS']);
  const result=completeness(a.facts,a.expected);
  await this.audit(tx,actor,q,'indicator.completeness',{complete:result.complete});
  return {...result,synthetic:true,publicationVersion:q.publicationVersion};
 });}
 async resource(actor:string,q:ResourceQuery){return this.run(actor,async tx=>{
  const domain=Object.hasOwn(crossDomains,q.metric)?crossDomains[q.metric]:undefined;if(!domain)throw new BadRequestException('Unknown cross-domain metric');
  const a=await this.load(tx,actor,q,['LEARNERS',domain]);
  const result=resourceRatio(q.metric,a.facts,q.institutionId,a.expected,q.category,30);
  await this.audit(tx,actor,q,'indicator.cross_domain',{metric:q.metric,status:result.status});
  return {...result,synthetic:true,publicationVersion:q.publicationVersion,category:q.category,maximumObservationSkewDays:30,definitionStatus:'DRAFT_SYNTHETIC'};
 });}
 async compare(actor:string,q:CompareQuery){return this.run(actor,async tx=>{
  const m=metric(q.metric);if(!m||m.domain!==q.domain)throw new NotFoundException();
  let filters:Filters={};try{if(q.dimensions){const p=JSON.parse(q.dimensions);if(!p||Array.isArray(p)||typeof p!=='object')throw Error();filters=p;}validateFilters(m,filters);}catch{throw new BadRequestException('Invalid dimensions');}
  const a=await this.load(tx,actor,{...q,periodId:q.baselinePeriodId,publicationVersion:q.baselineVersion},[q.domain]);
  const b=await this.load(tx,actor,q,[q.domain]);
  if(a.pub.version>b.pub.version||a.period.startsAt>b.period.startsAt||a.period.curriculumId!==b.period.curriculumId||a.period.id!==b.period.id&&(a.period.term!==b.period.term||+a.period.endsAt-+a.period.startsAt!==+b.period.endsAt-+b.period.startsAt))throw new BadRequestException('Incompatible or reversed comparison periods');
  const policy={minimumCoverage:0,minimumCohort:null};
  const before=calculate(m,a.facts,[q.institutionId],filters,policy),after=calculate(m,b.facts,[q.institutionId],filters,policy);
  // Compare reported counts only if the observed dimension support is unchanged.
  const grain=(facts:typeof a.facts,ids:string[])=>facts.filter(f=>ids.includes(f.id)).map(f=>JSON.stringify(m.dimensions.map(k=>f.payload[k]??null))).sort().join('|');
  const sameSupport=grain(a.facts,before.factIds)===grain(b.facts,after.factIds)&&JSON.stringify(a.expected.map(x=>JSON.stringify(x)).sort())===JSON.stringify(b.expected.map(x=>JSON.stringify(x)).sort());
  const result=change(sameSupport?before:{...before,status:'PARTIAL'},after,m.operation==='RATIO'||m.operation==='CONNECTED'?m.scale??1:undefined);
  await this.audit(tx,actor,q,'indicator.compared',{metric:m.code,baselineVersion:q.baselineVersion,baselinePeriodId:q.baselinePeriodId,status:result.status});
  return {metric:m.code,metricVersion:m.version,before,after,change:result,comparableObservedDimensions:sameSupport,comparisonType:a.period.id===b.period.id?'PUBLICATION_REVISION':'MATCHED_TERM',baselineVersion:a.pub.version,publicationVersion:b.pub.version,synthetic:true};
 });}
 async freshness(actor:string,q:Scope&{domain:Domain}){return this.run(actor,async tx=>{
  const a=await this.load(tx,actor,q,[q.domain]);
  const now=new Date(),sources=new Map<string,{sourceCode:string;oldestObservedAt:string;latestObservedAt:string;refreshHours:number|null;status:string;ageHours:number|null}>();
  for(const e of a.entries){const s=e.fact.snapshot.batch.source,at=e.fact.snapshot.observedAt,iso=at.toISOString();const prev=sources.get(s.id);
   if(!prev)sources.set(s.id,{sourceCode:s.code,oldestObservedAt:iso,latestObservedAt:iso,refreshHours:s.refreshHours,...freshness(at,now,s.refreshHours)});
   else{if(iso<prev.oldestObservedAt)Object.assign(prev,{oldestObservedAt:iso,...freshness(at,now,s.refreshHours)});if(iso>prev.latestObservedAt)prev.latestObservedAt=iso;if(at>now){prev.status='INVALID_OBSERVATION';prev.ageHours=null;}}
  }
  await this.audit(tx,actor,q,'indicator.freshness',{domain:q.domain,sourceCount:sources.size});
  return {asOf:now.toISOString(),sources:[...sources.values()].sort((a,b)=>a.sourceCode.localeCompare(b.sourceCode)),synthetic:true};
 });}
}
class FreshnessQuery extends Scope{@IsEnum(Domain) domain:Domain;}
@ApiTags('advanced-intelligence') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('intelligence')
export class AdvancedIntelligenceController{
 constructor(private service:AdvancedIntelligenceService){}
 @Get('completeness') coverage(@Req() r:ActorRequest,@Query() q:Scope){return this.service.coverage(r.actor,q);}
 @Get('resource-pressure') resource(@Req() r:ActorRequest,@Query() q:ResourceQuery){return this.service.resource(r.actor,q);}
 @Get('compare') compare(@Req() r:ActorRequest,@Query() q:CompareQuery){return this.service.compare(r.actor,q);}
 @Get('freshness') freshness(@Req() r:ActorRequest,@Query() q:FreshnessQuery){return this.service.freshness(r.actor,q);}
}
