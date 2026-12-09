import {Controller,Get,Post,Param,Query,Body,Req,UseGuards,Injectable,NotFoundException,ConflictException,ForbiddenException,BadRequestException,ParseUUIDPipe} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Prisma,DecisionKind,InterventionState} from '@prisma/client';
import {IsUUID,IsString,Length,Matches,IsInt,Min,Max,IsEnum,IsIn,IsArray,ArrayMinSize,ArrayMaxSize,ValidateNested,IsISO8601,IsOptional} from 'class-validator';
import {Type} from 'class-transformer';
import {AuthGuard,ActorRequest} from './auth';
import {RiskService,RiskScope} from './risk';
import {interventionNext,InterventionAction} from './domain/workflow';
import {categories,recommendations,nextStage} from './domain/intervention';
class Milestone{
 @IsString() @Length(3,150) title:string;
 @IsISO8601({strict:true}) dueAt:string;
}
class Proposal extends RiskScope{
 @IsUUID() evidenceEvaluationId:string;
 @IsString() @Length(5,150) title:string;
 @IsString() @Length(10,2000) rationale:string;
 @IsString() @Length(10,1000) expectedOutcome:string;
 @IsString() @Matches(/^\d{1,16}(\.\d{1,2})?$/) estimatedCost:string;
 @IsString() @Matches(/^\d{1,18}(\.\d{1,6})?$/) targetValue:string;
 @IsIn(['HIGHER','LOWER']) targetDirection:string;
 @IsISO8601({strict:true}) deadline:string;
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({each:true}) @Type(()=>Milestone) milestones:Milestone[];
}
export class Create extends Proposal{
 @IsUUID() caseId:string;
 @IsString() @Length(3,80) category:string;
}
export class Revise extends Proposal{@IsInt() @Min(0) @Max(2147483646) expectedVersion:number;}
export class Mutation extends RiskScope{
 @IsInt() @Min(0) @Max(2147483646) expectedVersion:number;
 @IsString() @Length(5,500) rationale:string;
 @IsIn(['submit','review','cancel']) action:InterventionAction;
}
export class Decide extends RiskScope{
 @IsInt() @Min(0) @Max(2147483646) expectedVersion:number;
 @IsUUID() proposalId:string;
 @IsUUID() authorityId:string;
 @IsEnum(DecisionKind) decision:DecisionKind;
 @IsString() @Length(5,500) rationale:string;
}
class Queue extends RiskScope{
 @IsOptional() @IsEnum(InterventionState) state?:InterventionState;
 @Type(()=>Number) @IsInt() @Min(1) @Max(100) limit=50;
}
@Injectable()
export class InterventionService{
 constructor(private risk:RiskService){}
 async scopedCase(tx:Prisma.TransactionClient,caseId:string,q:RiskScope){
  const c=await tx.riskCase.findUnique({where:{id:caseId},include:{rule:true}});
  if(!c||c.institutionId!==q.institutionId||c.rule.scopeKey!=='INSTITUTION:'+q.institutionId||c.rule.domain!==q.domain||c.rule.purpose!==q.purpose||!c.rule.code.startsWith('DEMO-RISK-')||!c.periodId)throw new NotFoundException();
  const p=await tx.academicPeriod.findUnique({where:{id:c.periodId}}),now=new Date();
  if(!p?.code.startsWith('DEMO-'))throw new NotFoundException();
  const memberships=await tx.institutionJurisdictionMembership.findMany({where:{institutionId:q.institutionId,authorityScheme:'DEMO',validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:p.startsAt}}]}});
  if(memberships.length!==1||memberships[0].jurisdictionId!==c.jurisdictionId||memberships[0].validFrom>p.startsAt||memberships[0].validUntil&&(memberships[0].validUntil<=now||memberships[0].validUntil<p.endsAt))throw new NotFoundException();
  return c;
 }
 async scoped(tx:Prisma.TransactionClient,id:string,q:RiskScope){
  const i=await tx.intervention.findUnique({where:{id},include:{proposals:{orderBy:{revision:'desc'},take:1,include:{decisions:true}}}});
  if(!i||!i.proposals[0])throw new NotFoundException();
  const c=await this.scopedCase(tx,i.caseId,q);return {i,c,p:i.proposals[0]};
 }
 async transition(tx:Prisma.TransactionClient,id:string,version:number,from:InterventionState,to:InterventionState,action:string,actor:string,rationale:string,extra:Prisma.InterventionUncheckedUpdateManyInput={}){
  if(rationale.trim().length<5)throw new BadRequestException('Rationale required');
  const changed=await tx.intervention.updateMany({where:{id,version,state:from},data:{...extra,state:to,version:{increment:1}}});
  if(changed.count!==1)throw new ConflictException('Stale intervention version');
  await tx.interventionTransition.create({data:{interventionId:id,sequence:version+1,fromState:from,toState:to,action,actorId:actor,rationale}});
  await tx.auditEvent.create({data:{actor,action:'intervention.'+action.toLowerCase(),target:id,detail:{version:version+1,from,to}}});
  await tx.outboxEvent.create({data:{eventType:'intervention.changed',aggregateType:'Intervention',aggregateId:id,aggregateVersion:version+1,payload:{interventionId:id,state:to,synthetic:true}}});
  return {id,state:to,version:version+1,synthetic:true};
 }
 private async proposalData(tx:Prisma.TransactionClient,caseId:string,q:Proposal,actor:string){
  const e=await tx.riskEvaluation.findUnique({where:{id:q.evidenceEvaluationId},include:{indicator:{include:{publication:true}},ruleVersion:true}});
  if(!e||e.caseId!==caseId||e.result!=='BREACH'||e.indicator.suppressed||e.indicator.value===null||!e.indicator.publication.synthetic||e.indicator.institutionId!==q.institutionId||e.indicator.purpose!==q.purpose)throw new BadRequestException('Verified case breach evidence required');
  const deadline=new Date(q.deadline),now=new Date();
  if(!Number.isFinite(+deadline)||deadline<=now||!Array.isArray(q.milestones)||!q.milestones.length||q.milestones.length>20||q.milestones.some(m=>!Number.isFinite(+new Date(m.dueAt))||new Date(m.dueAt)<=now||new Date(m.dueAt)>deadline||m.title.trim().length<3))throw new BadRequestException('Invalid milestone or deadline');
  const estimatedCost=new Prisma.Decimal(q.estimatedCost),targetValue=new Prisma.Decimal(q.targetValue);
  if(!estimatedCost.isFinite()||estimatedCost.lt(0)||estimatedCost.decimalPlaces()>2||estimatedCost.gte('10000000000000000')||!targetValue.isFinite()||targetValue.lt(0)||targetValue.decimalPlaces()>6||targetValue.gte('1000000000000000000')||!['HIGHER','LOWER'].includes(q.targetDirection))throw new BadRequestException('Invalid cost or target');
  if((['LT','LTE'].includes(e.ruleVersion.operator)&&q.targetDirection!=='HIGHER')||(['GT','GTE'].includes(e.ruleVersion.operator)&&q.targetDirection!=='LOWER')||e.ruleVersion.operator==='EQ')throw new BadRequestException('Target direction must address the breached condition');
  if(q.targetDirection==='HIGHER'?!targetValue.gt(e.indicator.value):!targetValue.lt(e.indicator.value))throw new BadRequestException('Target must improve on baseline in chosen direction');
  return {authorId:actor,title:q.title.trim(),rationale:q.rationale.trim(),expectedOutcome:q.expectedOutcome.trim(),estimatedCost,currency:'KES',targetValue,targetDirection:q.targetDirection,evidenceEvaluationId:e.id,actionPlan:{milestones:q.milestones.map((m,index)=>({key:index+1,title:m.title.trim(),dueAt:new Date(m.dueAt).toISOString()}))}};
 }
 async recommend(actor:string,caseId:string,q:RiskScope,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'intervention:draft');const c=await this.scopedCase(tx,caseId,q);
  if(c.state!=='VERIFIED')throw new ConflictException('Verified risk case required');
  const evidence=await tx.riskEvaluation.findMany({where:{caseId,result:'BREACH'},select:{id:true,explanation:true,indicatorId:true},orderBy:{evaluatedAt:'desc'},take:10});
  await tx.auditEvent.create({data:{actor,action:'intervention.recommendation.read',target:caseId,detail:{domain:q.domain}}});
  return {...recommendations(q.domain),caseId,evidence,synthetic:true};
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async create(actor:string,q:Create,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'intervention:draft');const c=await this.scopedCase(tx,q.caseId,q);
  if(c.state!=='VERIFIED')throw new ConflictException('Verified risk case required');
  if(!categories[q.domain]?.includes(q.category))throw new BadRequestException('Unsupported category');
  const proposal=await this.proposalData(tx,c.id,q,actor);
  const i=await tx.intervention.create({data:{caseId:c.id,category:q.category,deadline:new Date(q.deadline),proposals:{create:{...proposal,revision:1}}}});
  await tx.interventionTransition.create({data:{interventionId:i.id,sequence:0,toState:'DRAFT',action:'DRAFTED',actorId:actor,rationale:'Human-authored synthetic proposal'}});
  await tx.auditEvent.create({data:{actor,action:'intervention.drafted',target:i.id,detail:{caseId:c.id}}});
  await tx.outboxEvent.create({data:{eventType:'intervention.changed',aggregateType:'Intervention',aggregateId:i.id,aggregateVersion:0,payload:{interventionId:i.id,state:'DRAFT',synthetic:true}}});
  return {id:i.id,state:i.state,version:i.version,synthetic:true};
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async revise(actor:string,id:string,q:Revise,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'intervention:draft');const {i,c,p}=await this.scoped(tx,id,q);
  if(i.version!==q.expectedVersion||!['DRAFT','REVISION_REQUIRED'].includes(i.state)||c.state!=='VERIFIED'||p.authorId!==actor)throw new ConflictException('Revision not permitted');
  const proposal=await this.proposalData(tx,c.id,q,actor);
  await tx.interventionProposal.create({data:{...proposal,interventionId:id,revision:p.revision+1}});
  return this.transition(tx,id,i.version,i.state,i.state,'REVISED',actor,q.rationale,{deadline:new Date(q.deadline)});
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async mutate(actor:string,id:string,q:Mutation,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,q.action==='review'?'intervention:review':'intervention:draft');const {i,c,p}=await this.scoped(tx,id,q);
  if(i.version!==q.expectedVersion)throw new ConflictException('Stale intervention version');
  if(q.action==='review'?actor===p.authorId:actor!==p.authorId)throw new ForbiddenException('Independent review / proposal owner required');
  if(q.action!=='cancel'&&c.state!=='VERIFIED')throw new ConflictException('Case no longer verified');
  if(q.action==='submit'&&(!i.deadline||i.deadline<=new Date()||(p.actionPlan as {milestones:{dueAt:string}[]}).milestones.some(m=>new Date(m.dueAt)<=new Date())))throw new ConflictException('Proposal deadline expired');
  if(q.action==='submit'&&i.state==='REVISION_REQUIRED'&&p.decisions.length)throw new ConflictException('New proposal revision required');
  let next:InterventionState;try{next=interventionNext(i.state,q.action);}catch{throw new ConflictException('Invalid intervention transition');}
  return this.transition(tx,id,i.version,i.state,next,q.action,actor,q.rationale);
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async decide(actor:string,id:string,q:Decide,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'intervention:approve');const {i,c,p}=await this.scoped(tx,id,q);
  if(i.version!==q.expectedVersion||i.state!=='UNDER_REVIEW'||p.id!==q.proposalId||c.state!=='VERIFIED'||!i.deadline||i.deadline<=new Date())throw new ConflictException('Current reviewed proposal required');
  if(p.authorId===actor||p.decisions.some(d=>d.actorId===actor))throw new ForbiddenException('Independent stage approver required');
  if(p.estimatedCost===null||p.currency!=='KES')throw new ConflictException('Cost must be explicit');
  const stage=nextStage(p.estimatedCost,p.decisions);if(!stage)throw new ConflictException('No pending approval stage');
  const now=new Date();
  const authority=await tx.approvalAuthority.findUnique({where:{id:q.authorityId},include:{assignment:{include:{principal:true,organisation:true,role:{include:{permissions:{include:{permission:true}}}},entitlements:true,receivedDelegations:true}}}});
  const a=authority?.assignment;
  if(!authority||!a||authority.category!==i.category||authority.action!==stage||authority.validFrom>now||authority.validUntil&&authority.validUntil<=now||a.principalId!==actor||!a.principal.active||a.institutionId!==q.institutionId||a.jurisdictionId!==null||a.authorityScheme!=='DEMO'||a.revokedAt||a.validFrom>now||a.validUntil&&a.validUntil<=now||!a.organisation.code.startsWith('DEMO-')||a.role.organisationId!==a.organisationId||a.receivedDelegations.length||!a.role.permissions.some(x=>x.permission.code==='intervention:approve')||!a.entitlements.some(x=>x.domain===q.domain&&x.purpose===q.purpose&&x.sensitivity==='INTERNAL')||authority.monetaryLimit===null||authority.monetaryLimit.lt(p.estimatedCost))throw new ForbiddenException('Stage or monetary authority insufficient');
  await tx.interventionDecision.create({data:{proposalId:p.id,authorityId:authority.id,actorId:actor,stage,decision:q.decision,rationale:q.rationale}});
  const next=q.decision==='REJECT'?'REJECTED':q.decision==='REQUEST_REVISION'?'REVISION_REQUIRED':stage==='TECHNICAL'&&p.estimatedCost.gt(0)?'UNDER_REVIEW':'APPROVED';
  return this.transition(tx,id,i.version,i.state,next,'DECISION_'+stage,actor,q.rationale);
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async dashboard(actor:string,q:RiskScope,existingTx?:Prisma.TransactionClient,periodId?:string){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'intervention:read');
  const rows=await tx.intervention.findMany({where:{riskCase:{institutionId:q.institutionId,periodId,rule:{domain:q.domain,purpose:q.purpose,scopeKey:'INSTITUTION:'+q.institutionId,code:{startsWith:'DEMO-RISK-'}}}},include:{proposals:{orderBy:{revision:'desc'},take:1},tasks:true,outcomes:{orderBy:{verifiedAt:'desc'},take:1}},take:501});
  if(rows.length>500)throw new ConflictException('Dashboard pilot limit');
  const states:Record<string,number>={},now=new Date();let proposed=new Prisma.Decimal(0),approved=new Prisma.Decimal(0),overdue=0,accepted=0,missingCost=0;
  const authorised=['APPROVED','ASSIGNED','IN_PROGRESS','AWAITING_VERIFICATION','VERIFIED','CLOSED'];
  for(const i of rows){
   await this.scopedCase(tx,i.caseId,q);states[i.state]=(states[i.state]??0)+1;
   const cost=i.proposals[0]?.estimatedCost;if(cost===null||cost===undefined)missingCost++;else if(!['REJECTED','CANCELLED'].includes(i.state)){proposed=proposed.plus(cost);if(authorised.includes(i.state))approved=approved.plus(cost);}
   overdue+=i.tasks.filter(t=>!['COMPLETED','CANCELLED'].includes(t.state)&&t.dueAt<now).length;
   if(['VERIFIED','CLOSED'].includes(i.state)&&i.outcomes[0]?.result==='ACCEPTED')accepted++;
  }
  await tx.auditEvent.create({data:{actor,action:'intervention.dashboard.read',target:q.institutionId,detail:{domain:q.domain,purpose:q.purpose,count:rows.length}}});
  return {asOf:now.toISOString(),states,total:rows.length,overdueTasks:overdue,acceptedCurrentOutcomes:accepted,estimatedProposedCost:proposed.toFixed(2),estimatedApprovedCost:approved.toFixed(2),missingCost,currency:'KES',costInterpretation:'ESTIMATES_NOT_COMMITMENTS_OR_EXPENDITURE',synthetic:true};
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async list(actor:string,q:Queue){return this.risk.run(actor,async tx=>{
  await this.risk.authorise(tx,actor,q,'intervention:read');
  const rows=await tx.intervention.findMany({where:{state:q.state,riskCase:{institutionId:q.institutionId,rule:{domain:q.domain,purpose:q.purpose,scopeKey:'INSTITUTION:'+q.institutionId,code:{startsWith:'DEMO-RISK-'}}}},orderBy:[{updatedAt:'desc'},{id:'asc'}],take:q.limit});
  for(const i of rows)await this.scopedCase(tx,i.caseId,q);
  await tx.auditEvent.create({data:{actor,action:'intervention.list',target:q.institutionId,detail:{count:rows.length}}});return {items:rows,synthetic:true};
 });}
 async detail(actor:string,id:string,q:RiskScope){return this.risk.run(actor,async tx=>{
  await this.risk.authorise(tx,actor,q,'intervention:read');const {i}=await this.scoped(tx,id,q);
  const proposals=await tx.interventionProposal.findMany({where:{interventionId:id},include:{decisions:true},orderBy:{revision:'desc'},take:50});
  const history=await tx.interventionTransition.findMany({where:{interventionId:id},orderBy:{sequence:'desc'},take:100});
  await tx.auditEvent.create({data:{actor,action:'intervention.read',target:id,detail:{purpose:q.purpose}}});
  return {intervention:i,proposals,history,synthetic:true};
 });}
}
@ApiTags('interventions') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('interventions')
export class InterventionController{
 constructor(private service:InterventionService){}
 @Get('dashboard') dashboard(@Req() r:ActorRequest,@Query() q:RiskScope){return this.service.dashboard(r.actor,q);}
 @Get() list(@Req() r:ActorRequest,@Query() q:Queue){return this.service.list(r.actor,q);}
 @Get('recommendations/:caseId') recommend(@Req() r:ActorRequest,@Param('caseId',ParseUUIDPipe) id:string,@Query() q:RiskScope){return this.service.recommend(r.actor,id,q);}
 @Post() create(@Req() r:ActorRequest,@Body() q:Create){return this.service.create(r.actor,q);}
 @Get(':id') detail(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:RiskScope){return this.service.detail(r.actor,id,q);}
 @Post(':id/revise') revise(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Revise){return this.service.revise(r.actor,id,q);}
 @Post(':id/actions') mutate(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Mutation){return this.service.mutate(r.actor,id,q);}
 @Post(':id/decisions') decide(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Decide){return this.service.decide(r.actor,id,q);}
}
