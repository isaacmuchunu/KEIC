import {Controller,Get,Post,Body,Query,Req,Param,UseGuards,Injectable,ConflictException,ForbiddenException,BadRequestException,NotFoundException,ParseUUIDPipe} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Prisma,VerificationResult} from '@prisma/client';
import {IsInt,Min,Max,IsString,Length,IsUUID,IsEnum,IsBoolean,IsIn} from 'class-validator';
import {AuthGuard,ActorRequest} from './auth';
import {RiskService,RiskScope} from './risk';
import {InterventionService} from './interventions';
import {metric,calculate,validateFilters,Filters} from './domain/analytics';
import {canonical} from './domain/import-validation';
import {factInclude,toFact} from './intelligence';
import {change} from './domain/cross-domain';
class Versioned extends RiskScope{
 @IsInt() @Min(0) @Max(2147483646) expectedVersion:number;
 @IsString() @Length(5,500) rationale:string;
}
export class Verify extends Versioned{
 @IsUUID() followupId:string;
 @IsEnum(VerificationResult) decision:VerificationResult;
 @IsString() @Length(10,1000) limitations:string;
 @IsBoolean() evidenceReviewed:boolean;
}
export class Correct extends Versioned{
 @IsIn(['return_for_work','reopen','close']) action:'return_for_work'|'reopen'|'close';
}
@Injectable()
export class InterventionOutcomeService{
 constructor(private risk:RiskService,private interventions:InterventionService){}
 private async independent(tx:Prisma.TransactionClient,actor:string,id:string,authorId:string,approvers:string[]){
  if(actor===authorId||approvers.includes(actor)||await tx.interventionTask.count({where:{interventionId:id,assigneeId:actor}})||await tx.interventionEvidence.count({where:{interventionId:id,submittedBy:actor}}))throw new ForbiddenException('Independent verifier required');
 }
 async verify(actor:string,id:string,q:Verify,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'intervention:verify');const {i,c,p}=await this.interventions.scoped(tx,id,q);
  if(i.version!==q.expectedVersion||i.state!=='AWAITING_VERIFICATION'||c.state!=='VERIFIED')throw new ConflictException('Current completed intervention required');
  await this.independent(tx,actor,id,p.authorId,p.decisions.map(d=>d.actorId));
  if(!q.evidenceReviewed||q.limitations.trim().length<10)throw new BadRequestException('Human evidence review and limitations required');
  const tasks=await tx.interventionTask.findMany({where:{interventionId:id,proposalId:p.id},include:{evidence:true}});
  if(!tasks.length||tasks.some(t=>t.state!=='COMPLETED'||!t.completedAt||!t.evidence.some(e=>e.attempt===t.attempt)))throw new ConflictException('Current implementation evidence incomplete');
  const completedAt=new Date(Math.max(...tasks.map(t=>+t.completedAt!)));
  const start=await tx.interventionTransition.findFirst({where:{interventionId:id,action:'TASK_START'},orderBy:{sequence:'asc'}});
  const completion=await tx.interventionTransition.findFirst({where:{interventionId:id,action:'IMPLEMENTATION_COMPLETED'},orderBy:{sequence:'desc'}});
  if(!start||!completion||await tx.outcomeVerification.count({where:{interventionId:id,implementationSequence:completion.sequence}}))throw new ConflictException('Implementation already reviewed or missing');
  const e=p.evidenceEvaluationId?await tx.riskEvaluation.findUnique({where:{id:p.evidenceEvaluationId},include:{indicator:{include:{period:true,publication:true,definition:true}}}}):null;
  const a=e?.indicator,b=await tx.analyticalSnapshot.findUnique({where:{id:q.followupId},include:{period:true,publication:true,definition:true}});
  const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
  if(!a||!b||!a.publication.synthetic||!b.publication.synthetic||b.publicationId!==latest?.id||a.publication.version>=b.publication.version||a.periodId===b.periodId||a.period.curriculumId!==b.period.curriculumId||a.period.endsAt>b.period.startsAt||a.definitionId!==b.definitionId||a.dimensionKey!==b.dimensionKey||a.institutionId!==q.institutionId||b.institutionId!==q.institutionId||a.purpose!==q.purpose||b.purpose!==q.purpose||a.scopeKey!==b.scopeKey||a.jurisdictionId!==b.jurisdictionId||a.suppressed||b.suppressed||a.value===null||b.value===null||!a.period.code.startsWith('DEMO-')||!b.period.code.startsWith('DEMO-'))throw new BadRequestException('Distinct compatible latest follow-up required; a correction is not an outcome');
  const m=metric(a.definition.code);
  if(!m||m.domain!==q.domain||m.version!==a.definition.version||canonical(m)!==canonical(a.definition.formula))throw new ConflictException('Definition mismatch');
  if(['ATTENDANCE','TRANSITION','COMPETENCY'].includes(m.kind)&&(a.period.term!==b.period.term||+a.period.endsAt-+a.period.startsAt!==+b.period.endsAt-+b.period.startsAt))throw new BadRequestException('Matched reporting terms required');
  const now=new Date();
  const memberships=await tx.institutionJurisdictionMembership.findMany({where:{institutionId:q.institutionId,authorityScheme:'DEMO',validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:a.period.startsAt}}]}});
  if(memberships.length!==1||memberships[0].jurisdictionId!==a.jurisdictionId||memberships[0].validFrom>a.period.startsAt||memberships[0].validUntil&&(memberships[0].validUntil<=now||memberships[0].validUntil<b.period.endsAt))throw new ConflictException('Unstable historical membership');
  const filters=JSON.parse(a.dimensionKey) as Filters;validateFilters(m,filters);
  const check=async(s:typeof a,followup:boolean)=>{
   const entries=await tx.publicationEntry.findMany({where:{publicationId:s.publicationId,fact:{institutionId:q.institutionId,periodId:s.periodId,domain:q.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:q.domain}}}}}},include:{fact:{include:factInclude}},take:10001});
   if(entries.length>10000||entries.some(x=>!x.fact.snapshot.batch.source.code.startsWith('DEMO-')))throw new ConflictException('Evidence source or size limit');
   const result=calculate(m,entries.map(x=>toFact(x.fact)),[q.institutionId],filters,{minimumCoverage:100,minimumCohort:null});
   const lineage=await tx.analyticalLineage.findMany({where:{indicatorId:s.id},select:{factId:true}});
   if(result.status!=='AVAILABLE'||result.value===null||!s.value?.eq(result.value)||canonical(lineage.map(l=>l.factId).sort())!==canonical(result.factIds)||result.missingMeasureRows!==0)throw new ConflictException('Evidence does not reconcile');
   const used=entries.filter(x=>result.factIds.includes(x.fact.id));
   if(!used.length||used.some(x=>{const at=x.fact.snapshot.observedAt,age=(+now-+at)/3600000,h=x.fact.snapshot.batch.source.refreshHours;return at<s.period.startsAt||at>=s.period.endsAt||at>now||(followup?(at<=completedAt||at<=completion.occurredAt||h===null||age>h):at>=start.occurredAt);}))throw new ConflictException('Observation timing or freshness invalid');
   return {result,support:canonical(used.map(x=>canonical([x.fact.dimensionKey,x.fact.snapshot.batch.sourceId,x.fact.snapshot.batch.contractId])).sort())};
  };
  const before=await check(a,false),after=await check(b,true);
  if(before.support!==after.support)throw new BadRequestException('Measurement source or dimension support changed');
  if(!p.targetValue||!['HIGHER','LOWER'].includes(p.targetDirection??''))throw new ConflictException('Approved target missing');
  const met=p.targetDirection==='HIGHER'?b.value.gte(p.targetValue):b.value.lte(p.targetValue);
  if(q.decision==='ACCEPTED'&&!met)throw new ConflictException('Approved target not reached');
  const measurement={baseline:before.result.value,followup:after.result.value,unit:after.result.unit,target:p.targetValue.toString(),direction:p.targetDirection,targetMet:met,change:change(before.result,after.result,m.operation==='RATIO'||m.operation==='CONNECTED'?m.scale??1:undefined),interpretation:'OBSERVED_CHANGE_NOT_CAUSAL_IMPACT',artifactVerification:'HUMAN_REVIEW_DECLARED_NOT_BYTE_VERIFIED'};
  const outcome=await tx.outcomeVerification.create({data:{interventionId:id,baselineId:a.id,followupId:b.id,verifierId:actor,implementationSequence:completion.sequence,result:q.decision,conclusion:q.rationale,limitations:q.limitations,measurement}});
  const result=await this.interventions.transition(tx,id,i.version,i.state,q.decision==='ACCEPTED'?'VERIFIED':'AWAITING_VERIFICATION','OUTCOME_'+q.decision,actor,q.rationale);
  return {...result,outcomeId:outcome.id,measurement};
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async correct(actor:string,id:string,q:Correct,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'intervention:verify');const {i,c,p}=await this.interventions.scoped(tx,id,q);
  if(i.version!==q.expectedVersion)throw new ConflictException('Stale intervention version');
  await this.independent(tx,actor,id,p.authorId,p.decisions.map(d=>d.actorId));
  const outcome=await tx.outcomeVerification.findFirst({where:{interventionId:id},orderBy:{verifiedAt:'desc'}});
  if(q.action==='close'){
   if(i.state!=='VERIFIED'||outcome?.result!=='ACCEPTED')throw new ConflictException('Verified outcome required');
   return this.interventions.transition(tx,id,i.version,i.state,'CLOSED','CLOSED',actor,q.rationale);
  }
  if(c.state!=='VERIFIED'||!outcome||q.action==='return_for_work'&&(i.state!=='AWAITING_VERIFICATION'||outcome.result==='ACCEPTED')||q.action==='reopen'&&i.state!=='CLOSED')throw new ConflictException('Corrective work not permitted');
  // Reopen the same approved tasks, not a new spending or resource authorisation.
  const changed=await tx.interventionTask.updateMany({where:{interventionId:id,proposalId:p.id,state:'COMPLETED'},data:{state:'PENDING',completedAt:null,attempt:{increment:1},version:{increment:1}}});
  if(!changed.count)throw new ConflictException('No completed tasks to reopen');
  return this.interventions.transition(tx,id,i.version,i.state,'IN_PROGRESS',q.action.toUpperCase(),actor,q.rationale);
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async read(actor:string,id:string,q:RiskScope){return this.risk.run(actor,async tx=>{
  await this.risk.authorise(tx,actor,q,'intervention:read');await this.interventions.scoped(tx,id,q);
  const items=await tx.outcomeVerification.findMany({where:{interventionId:id},orderBy:{verifiedAt:'desc'},take:100});
  await tx.auditEvent.create({data:{actor,action:'intervention.outcome.read',target:id,detail:{count:items.length}}});
  return {items,synthetic:true,interpretation:'OBSERVATIONAL_NOT_CAUSAL'};
 });}
}
@ApiTags('intervention-outcomes') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('interventions')
export class InterventionOutcomeController{
 constructor(private service:InterventionOutcomeService){}
 @Get(':id/outcomes') read(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:RiskScope){return this.service.read(r.actor,id,q);}
 @Post(':id/outcomes') verify(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Verify){return this.service.verify(r.actor,id,q);}
 @Post(':id/outcome-actions') correct(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Correct){return this.service.correct(r.actor,id,q);}
}
