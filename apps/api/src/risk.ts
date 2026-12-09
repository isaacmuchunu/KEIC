import {Controller,Post,Get,Body,Query,Param,Req,UseGuards,Injectable,ForbiddenException,NotFoundException,ConflictException,BadRequestException,ParseUUIDPipe} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Prisma,Domain,ComparisonOperator,RiskSeverity} from '@prisma/client';
import {IsUUID,IsEnum,IsString,Length,Matches,IsInt,Min,Max,IsOptional} from 'class-validator';
import {randomUUID} from 'node:crypto';
import {PrismaService} from './prisma.service';
import {AuthGuard,ActorRequest} from './auth';
import {metric,validateFilters,Filters,calculate} from './domain/analytics';
import {canonical} from './domain/import-validation';
import {factInclude,toFact} from './intelligence';
import {caseFingerprint,evaluateThreshold} from './domain/risk';
export class RiskScope{
 @IsUUID() institutionId:string;
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
}
export class Draft extends RiskScope{
 @IsUUID() definitionId:string;
 @IsString() @Length(3,150) name:string;
 @IsEnum(ComparisonOperator) operator:ComparisonOperator;
 @IsString() @Matches(/^-?\d{1,18}(\.\d{1,6})?$/) threshold:string;
 @IsInt() @Min(1) @Max(100) minimumCoverage:number;
 @IsInt() @Min(1) @Max(87600) maxAgeHours:number;
 @IsEnum(RiskSeverity) severity:RiskSeverity;
 @IsOptional() @IsString() @Length(2,2000) dimensions?:string;
}
export class Decision extends RiskScope{@IsString() @Length(5,500) rationale:string;}
export class Revision extends RiskScope{
 @IsString() @Matches(/^-?\d{1,18}(\.\d{1,6})?$/) threshold:string;
 @IsEnum(ComparisonOperator) operator:ComparisonOperator;
 @IsInt() @Min(1) @Max(100) minimumCoverage:number;
 @IsInt() @Min(1) @Max(87600) maxAgeHours:number;
 @IsEnum(RiskSeverity) severity:RiskSeverity;
}
class RuleQuery extends RiskScope{
 @IsOptional() @IsUUID() ruleId?:string;
}
class Evaluate extends RiskScope{@IsUUID() indicatorId:string;}
@Injectable()
export class RiskService{
 constructor(private db:PrismaService){}
 async run<T>(actor:string,fn:(tx:Prisma.TransactionClient)=>Promise<T>){
  if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.KEIC_SYNTHETIC_PUBLICATION!=='true'||process.env.KEIC_SYNTHETIC_RISK!=='true')throw new ForbiddenException('Risk engine restricted to disposable synthetic environment');
  try{return await this.db.$transaction(async tx=>{await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;return fn(tx);},{isolationLevel:'Serializable',timeout:30000});}
  catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&['P2002','P2034'].includes(e.code))throw new ConflictException('Concurrent risk mutation; reload and retry');throw e;}
 }
 async authorise(tx:Prisma.TransactionClient,actor:string,q:RiskScope,permission:string){
  const now=new Date(),school=await tx.institution.findUnique({where:{id:q.institutionId}});
  if(!school?.code.startsWith('DEMO-'))throw new NotFoundException();
  const aa=await tx.roleAssignment.findMany({where:{principalId:actor,principal:{active:true},institutionId:q.institutionId,jurisdictionId:null,authorityScheme:'DEMO',revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],role:{permissions:{some:{permission:{code:permission}}}},entitlements:{some:{domain:q.domain,purpose:q.purpose,sensitivity:'INTERNAL'}}},include:{organisation:true,role:true,receivedDelegations:true}});
  if(!aa.some(a=>a.organisation.code.startsWith('DEMO-')&&a.role.organisationId===a.organisationId&&!a.receivedDelegations.length))throw new NotFoundException();
 }
 private async rule(tx:Prisma.TransactionClient,id:string,q:RiskScope){
  const r=await tx.riskRuleVersion.findUnique({where:{id},include:{rule:true,definition:true}});
  if(!r||!r.rule.code.startsWith('DEMO-RISK-')||r.rule.scopeKey!=='INSTITUTION:'+q.institutionId||r.rule.purpose!==q.purpose||r.rule.domain!==q.domain||r.definition.domain!==q.domain)throw new NotFoundException();
  return r;
 }
 async list(actor:string,q:RuleQuery){return this.run(actor,async tx=>{
  await this.authorise(tx,actor,q,'risk:rule:read');
  const items=await tx.riskRule.findMany({where:{id:q.ruleId,domain:q.domain,purpose:q.purpose,scopeKey:'INSTITUTION:'+q.institutionId,code:{startsWith:'DEMO-RISK-'}},include:{versions:{orderBy:{version:'desc'},take:20}},orderBy:{id:'asc'},take:101});
  return {items:items.slice(0,100),truncated:items.length>100,synthetic:true};
 });}
 async quality(actor:string,q:RiskScope){return this.run(actor,async tx=>{
  await this.authorise(tx,actor,q,'risk:case:read');
  const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
  const issues=latest?await tx.riskEvaluation.findMany({where:{result:{in:['INSUFFICIENT_DATA','SUPPRESSED']},ruleVersion:{rule:{domain:q.domain,purpose:q.purpose,scopeKey:'INSTITUTION:'+q.institutionId,code:{startsWith:'DEMO-RISK-'}}},indicator:{publicationId:latest.id,institutionId:q.institutionId,purpose:q.purpose}},select:{id:true,result:true,explanation:true,evaluatedAt:true,ruleVersionId:true,indicatorId:true},orderBy:{evaluatedAt:'desc'},take:101}):[];
  await tx.auditEvent.createMany({data:{actor,action:'risk.quality.read',target:q.institutionId,detail:{purpose:q.purpose,domain:q.domain,count:Math.min(issues.length,100)}}});
  return {items:issues.slice(0,100),truncated:issues.length>100,publicationVersion:latest?.version??null,synthetic:true,classification:'DATA_QUALITY_NOT_SUBSTANTIVE_RISK'};
 });}
 async draft(actor:string,q:Draft,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.authorise(tx,actor,q,'risk:rule:draft');
  const d=await tx.indicatorDefinition.findUnique({where:{id:q.definitionId}});
  const m=d&&metric(d.code);
  // Only exact draft synthetic code definitions. Reported enrolment is not certified complete.
  if(!d||!m||d.domain!==q.domain||m.domain!==q.domain||d.version!==m.version||d.state!=='DRAFT'||canonical(d.formula)!==canonical(m)||m.code==='reported_enrolment')throw new BadRequestException('Ineligible synthetic definition');
  let filters:Filters={};
  try{if(q.dimensions){const v=JSON.parse(q.dimensions);if(!v||Array.isArray(v)||typeof v!=='object')throw Error();filters=v;}validateFilters(m,filters);
   if(m.kind==='ATTENDANCE'&&!filters.gradeCode)throw Error('GRADE_REQUIRED');
  }catch{throw new BadRequestException('Invalid rule dimensions');}
  const threshold=new Prisma.Decimal(q.threshold);
  if(!threshold.isFinite()||threshold.lt(0))throw new BadRequestException('Invalid threshold');
  const family=await tx.riskRule.create({data:{code:'DEMO-RISK-'+randomUUID(),name:q.name,domain:q.domain,scopeKey:'INSTITUTION:'+q.institutionId,purpose:q.purpose}});
  const r=await tx.riskRuleVersion.create({data:{ruleId:family.id,version:1,definitionId:d.id,dimensionKey:canonical(filters),createdBy:actor,operator:q.operator,threshold,minimumCoverage:q.minimumCoverage,maxAgeHours:q.maxAgeHours,severity:q.severity,effectiveFrom:new Date()}});
  await tx.auditEvent.createMany({data:{actor,action:'risk.rule.drafted',target:r.id,detail:{definitionId:d.id,domain:q.domain,purpose:q.purpose}}});
  return {id:r.id,ruleId:family.id,state:r.state,synthetic:true};
 };return existingTx?work(existingTx):this.run(actor,work);}
 async revise(actor:string,id:string,q:Revision,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.authorise(tx,actor,q,'risk:rule:draft');const r=await this.rule(tx,id,q);
  const latest=await tx.riskRuleVersion.findFirst({where:{ruleId:r.ruleId},orderBy:{version:'desc'}});
  if(latest?.id!==r.id||r.state==='DRAFT')throw new ConflictException('Revision requires latest non-draft version');
  const threshold=new Prisma.Decimal(q.threshold);if(!threshold.isFinite()||threshold.lt(0))throw new BadRequestException('Invalid threshold');
  const next=await tx.riskRuleVersion.create({data:{ruleId:r.ruleId,version:r.version+1,definitionId:r.definitionId,dimensionKey:r.dimensionKey,createdBy:actor,operator:q.operator,threshold,minimumCoverage:q.minimumCoverage,maxAgeHours:q.maxAgeHours,severity:q.severity,effectiveFrom:new Date()}});
  await tx.auditEvent.createMany({data:{actor,action:'risk.rule.revised',target:next.id,detail:{previousId:id}}});return {id:next.id,version:next.version,state:next.state,synthetic:true};
 };return existingTx?work(existingTx):this.run(actor,work);}
 async retire(actor:string,id:string,q:Decision,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.authorise(tx,actor,q,'risk:rule:approve');const r=await this.rule(tx,id,q);
  if(r.state!=='APPROVED'||r.createdBy===actor)throw new ConflictException('Independent retirement of approved rule required');
  const now=new Date();if(now<=r.effectiveFrom)throw new ConflictException('Retirement interval invalid');
  await tx.riskRuleVersion.update({where:{id},data:{state:'RETIRED',effectiveUntil:now}});
  await tx.auditEvent.createMany({data:{actor,action:'risk.rule.retired',target:id,detail:{rationale:q.rationale}}});return {id,state:'RETIRED',synthetic:true};
 };return existingTx?work(existingTx):this.run(actor,work);}
 async approve(actor:string,id:string,q:Decision,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.authorise(tx,actor,q,'risk:rule:approve');
  const r=await this.rule(tx,id,q);
  if(r.state!=='DRAFT')throw new ConflictException('Rule is not draft');
  if(r.createdBy===actor||r.createdBy==='UNRESOLVED')throw new ForbiddenException('Independent approval required');
  const now=new Date();
  if(r.effectiveUntil&&r.effectiveUntil<=now)throw new ConflictException('Expired rule');
  const prior=await tx.riskRuleVersion.findFirst({where:{ruleId:r.ruleId,state:'APPROVED'}});
  if(prior){if(prior.version>=r.version||now<=prior.effectiveFrom)throw new ConflictException('Invalid successor approval');await tx.riskRuleVersion.update({where:{id:prior.id},data:{state:'RETIRED',effectiveUntil:now}});}
  const updated=await tx.riskRuleVersion.update({where:{id},data:{state:'APPROVED',approvedBy:actor,approvedAt:now,effectiveFrom:now,approvalRationale:q.rationale}});
  const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
  if(latest)await tx.outboxEvent.create({data:{eventType:'risk.snapshots.ready',aggregateType:'RiskRuleVersion',aggregateId:id,aggregateVersion:r.version,payload:{publicationId:latest.id,publicationVersion:latest.version,synthetic:true}}});
  await tx.auditEvent.createMany({data:{actor,action:'risk.rule.approved',target:id,detail:{rationale:q.rationale,synthetic:true}}});return {id,state:updated.state,synthetic:true};
 };return existingTx?work(existingTx):this.run(actor,work);}
 async evaluate(actor:string,id:string,q:Evaluate,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.authorise(tx,actor,q,'risk:evaluate');
  const r=await this.rule(tx,id,q),now=new Date();
  if(r.state!=='APPROVED'||!r.approvedBy||!r.approvedAt||r.approvedBy===r.createdBy||r.effectiveFrom>now||r.effectiveUntil&&r.effectiveUntil<=now)throw new ConflictException('Rule is not approved and effective');
  await this.authorise(tx,r.approvedBy,q,'risk:rule:approve');
  const m=metric(r.definition.code);
  if(!m||r.definition.version!==m.version||r.definition.state!=='DRAFT'||canonical(r.definition.formula)!==canonical(m)||m.code==='reported_enrolment')throw new ConflictException('Definition ineligible');
  const s=await tx.analyticalSnapshot.findUnique({where:{id:q.indicatorId},include:{publication:true,period:true,lineage:true}});
  if(!s||s.definitionId!==r.definitionId||s.dimensionKey!==r.dimensionKey||s.purpose!==q.purpose||s.institutionId!==q.institutionId||s.scopeKey!==r.rule.scopeKey||!s.publication.synthetic||!s.period.code.startsWith('DEMO-'))throw new NotFoundException();
  const previous=await tx.riskEvaluation.findUnique({where:{ruleVersionId_indicatorId:{ruleVersionId:id,indicatorId:s.id}}});
  if(previous)return {id:previous.id,result:previous.result,caseId:previous.caseId,replayed:true,synthetic:true};
  // Do not open new cases from superseded publications. E08 on-demand fallback is separate.
  const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
  if(latest?.id!==s.publicationId)throw new ConflictException('Latest publication required for new risk evaluation');
  const memberships=await tx.institutionJurisdictionMembership.findMany({where:{institutionId:q.institutionId,authorityScheme:'DEMO',validFrom:{lte:s.period.startsAt},OR:[{validUntil:null},{validUntil:{gte:s.period.endsAt}}]}});
  if(memberships.length!==1||memberships[0].jurisdictionId!==s.jurisdictionId||memberships[0].validFrom>now||memberships[0].validUntil&&memberships[0].validUntil<=now)throw new ConflictException('Historical scope unresolved');
  const entries=await tx.publicationEntry.findMany({where:{publicationId:s.publicationId,fact:{institutionId:q.institutionId,periodId:s.periodId,domain:q.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:q.domain}}}}}},include:{fact:{include:factInclude}},take:10001});
  if(entries.length>10000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')))throw new ConflictException('Evidence source or size invalid');
  const filters=JSON.parse(r.dimensionKey) as Filters;validateFilters(m,filters);
  const actual=calculate(m,entries.map(e=>toFact(e.fact)),[q.institutionId],filters,{minimumCoverage:0,minimumCohort:null});
  const actualIds=actual.factIds.slice().sort();
  const sourceFresh=entries.filter(e=>actualIds.includes(e.fact.id)).every(e=>{
   const hours=e.fact.snapshot.batch.source.refreshHours;
   return hours!==null&&e.fact.snapshot.observedAt<=now&&(+now-+e.fact.snapshot.observedAt)/3600000<=hours;
  });
  const sameValue=actual.value===null?s.value===null:s.value?.eq(actual.value)===true;
  const eligible=sameValue&&canonical(s.lineage.map(l=>l.factId).sort())===canonical(actualIds)&&s.reportingCount===actual.reportingInstitutions&&s.expectedCount===actual.expectedInstitutions&&sourceFresh;
  const evaluation=evaluateThreshold(r,{value:s.value,reportingCount:s.reportingCount,expectedCount:s.expectedCount,suppressed:s.suppressed,status:actual.status,oldestObservation:actual.oldestObservation?new Date(actual.oldestObservation):null,eligible},now);
  let caseId:string|null=null;
  if(evaluation.result==='BREACH'){
   const fingerprint=caseFingerprint(r.ruleId,r.rule.scopeKey,r.rule.purpose,s.periodId,s.dimensionKey);
   const existing=await tx.riskCase.findFirst({where:{fingerprint,state:{notIn:['DISMISSED','CLOSED']}}});
   if(existing){caseId=existing.id; /* New evidence never changes human verification state automatically. */}
   else{
    const c=await tx.riskCase.create({data:{ruleId:r.ruleId,fingerprint,jurisdictionId:s.jurisdictionId,institutionId:s.institutionId,dimensionKey:s.dimensionKey,periodId:s.periodId,severity:r.severity}});
    caseId=c.id;
    await tx.riskCaseTransition.create({data:{caseId,sequence:0,toState:'OPEN',action:'DETECTED',actorId:actor,rationale:'Synthetic threshold breach; human verification required'}});
    await tx.outboxEvent.create({data:{eventType:'risk.case.opened',aggregateType:'RiskCase',aggregateId:caseId,aggregateVersion:0,payload:{caseId,synthetic:true}}});
   }
  }
  const e=await tx.riskEvaluation.create({data:{ruleVersionId:id,indicatorId:s.id,result:evaluation.result,observedValue:evaluation.observedValue,coverage:evaluation.coverage,explanation:evaluation.reason,evaluatedBy:actor,confidenceLabel:evaluation.result==='BREACH'?'DETERMINISTIC_UNVERIFIED':null,caseId}});
  await tx.auditEvent.createMany({data:{actor,action:'risk.evaluated',target:e.id,detail:{ruleVersionId:id,indicatorId:s.id,result:e.result,caseId}}});
  return {id:e.id,result:e.result,reason:e.explanation,caseId,synthetic:true,humanVerificationRequired:e.result==='BREACH'};
 };return existingTx?work(existingTx):this.run(actor,work);}
}
@ApiTags('risk-intelligence') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('risk')
export class RiskController{
 constructor(private service:RiskService){}
 @Get('rules') list(@Req() r:ActorRequest,@Query() q:RuleQuery){return this.service.list(r.actor,q);}
 @Get('quality') quality(@Req() r:ActorRequest,@Query() q:RiskScope){return this.service.quality(r.actor,q);}
 @Post('rules') draft(@Req() r:ActorRequest,@Body() q:Draft){return this.service.draft(r.actor,q);}
 @Post('rules/:id/revise') revise(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Revision){return this.service.revise(r.actor,id,q);}
 @Post('rules/:id/retire') retire(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Decision){return this.service.retire(r.actor,id,q);}
 @Post('rules/:id/approve') approve(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Decision){return this.service.approve(r.actor,id,q);}
 @Post('rules/:id/evaluate') evaluate(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Evaluate){return this.service.evaluate(r.actor,id,q);}
}
