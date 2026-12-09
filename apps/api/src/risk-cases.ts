import {Controller,Get,Post,Param,Body,Query,Req,UseGuards,Injectable,NotFoundException,ConflictException,ForbiddenException,BadRequestException,ParseUUIDPipe} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Prisma,RiskCaseState,Domain} from '@prisma/client';
import {IsIn,IsInt,Min,Max,IsString,Length,IsUUID,IsOptional,IsISO8601,IsEnum} from 'class-validator';
import {Type} from 'class-transformer';
import {AuthGuard,ActorRequest} from './auth';
import {RiskService,RiskScope} from './risk';
import {riskNext,RiskAction} from './domain/workflow';
const actions=['acknowledge','review','verify','dismiss','resolve','close','reopen','assign','escalate'] as const;
type Action=typeof actions[number];
class Mutation extends RiskScope{
 @IsIn(actions) action:Action;
 @IsInt() @Min(0) @Max(2147483646) expectedVersion:number;
 @IsString() @Length(5,500) rationale:string;
 @IsOptional() @IsUUID() ownerId?:string;
 @IsOptional() @IsISO8601({strict:true}) dueAt?:string;
 @IsOptional() @IsUUID() evidenceId?:string;
}
class Queue extends RiskScope{
 @IsOptional() @IsUUID() periodId?:string;
 @IsOptional() @IsEnum(RiskCaseState) state?:RiskCaseState;
 @Type(()=>Number) @IsInt() @Min(1) @Max(100) limit:number=50;
}
const terminal=['DISMISSED','CLOSED','RESOLVED'];
@Injectable()
export class RiskCaseService{
 constructor(private risk:RiskService){}
 async find(tx:Prisma.TransactionClient,id:string,q:RiskScope){
  const c=await tx.riskCase.findUnique({where:{id},include:{rule:true}});
  if(!c||c.institutionId!==q.institutionId||c.rule.scopeKey!=='INSTITUTION:'+q.institutionId||c.rule.domain!==q.domain||c.rule.purpose!==q.purpose||!c.rule.code.startsWith('DEMO-RISK-')||!c.periodId)throw new NotFoundException();
  const now=new Date(),period=await tx.academicPeriod.findUnique({where:{id:c.periodId}});
  if(!period?.code.startsWith('DEMO-'))throw new NotFoundException();
  const memberships=await tx.institutionJurisdictionMembership.findMany({where:{institutionId:q.institutionId,authorityScheme:'DEMO',validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]}});
  if(memberships.length!==1||memberships[0].jurisdictionId!==c.jurisdictionId||memberships[0].validFrom>period.startsAt||memberships[0].validUntil&&(memberships[0].validUntil<=now||memberships[0].validUntil<period.endsAt))throw new NotFoundException();
  return c;
 }
 async notifications(actor:string,q:RiskScope,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'risk:case:read');
  // Use scoped case IDs to select only the caller's safe notification records.
  const ids=await tx.riskCase.findMany({where:{institutionId:q.institutionId,periodId:{not:null},rule:{domain:q.domain,purpose:q.purpose,scopeKey:'INSTITUTION:'+q.institutionId,code:{startsWith:'DEMO-RISK-'}}},select:{id:true},take:501});
  if(ids.length>500)throw new ConflictException('Notification scope exceeds pilot limit');
  const valid:string[]=[];for(const c of ids){await this.find(tx,c.id,q);valid.push(c.id);}
  const items=valid.length?await tx.notificationRecord.findMany({where:{recipientId:actor,channel:'IN_APP',templateCode:'RISK_CASE_ASSIGNED',OR:valid.map(id=>({eventKey:{startsWith:id+':'}}))},select:{id:true,eventKey:true,templateCode:true,safePayload:true,createdAt:true,readAt:true},orderBy:[{createdAt:'desc'},{id:'asc'}],take:101}):[];
  await tx.auditEvent.create({data:{actor,action:'risk.notifications.read',target:q.institutionId,detail:{domain:q.domain,purpose:q.purpose,count:Math.min(items.length,100)}}});
  return {items:items.slice(0,100),truncated:items.length>100,synthetic:true};
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async markRead(actor:string,id:string,q:RiskScope,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'risk:case:read');
  const n=await tx.notificationRecord.findFirst({where:{id,recipientId:actor,channel:'IN_APP',templateCode:'RISK_CASE_ASSIGNED'}});
  if(!n)throw new NotFoundException();
  const payload=n.safePayload as {caseId?:unknown};
  if(typeof payload?.caseId!=='string'||!n.eventKey.startsWith(payload.caseId+':'))throw new NotFoundException();
  await this.find(tx,payload.caseId,q);
  if(!n.readAt){await tx.notificationRecord.updateMany({where:{id,recipientId:actor,readAt:null},data:{readAt:new Date()}});await tx.auditEvent.create({data:{actor,action:'risk.notification.acknowledged',target:id,detail:{caseId:payload.caseId}}});}
  return {id,read:true,synthetic:true};
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async list(actor:string,q:Queue,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'risk:case:read');
  const cases=await tx.riskCase.findMany({where:{institutionId:q.institutionId,periodId:q.periodId??{not:null},rule:{domain:q.domain,purpose:q.purpose,scopeKey:'INSTITUTION:'+q.institutionId,code:{startsWith:'DEMO-RISK-'}},state:q.state},orderBy:[{severity:'desc'},{openedAt:'asc'},{id:'asc'}],take:q.limit});
  const items=[];for(const c of cases)items.push(await this.find(tx,c.id,q));
  await tx.auditEvent.create({data:{actor,action:'risk.cases.read',target:q.institutionId,detail:{domain:q.domain,purpose:q.purpose,count:items.length}}});return {items,synthetic:true,limit:q.limit};
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async detail(actor:string,id:string,q:RiskScope){return this.risk.run(actor,async tx=>{
  await this.risk.authorise(tx,actor,q,'risk:case:read');const c=await this.find(tx,id,q);
  const evidence=await tx.riskEvaluation.findMany({where:{caseId:id},include:{indicator:{select:{publicationId:true,periodId:true,definitionId:true,suppressed:true}},ruleVersion:{select:{version:true,operator:true,threshold:true}}},orderBy:{evaluatedAt:'desc'},take:100});
  const history=await tx.riskCaseTransition.findMany({where:{caseId:id},orderBy:{sequence:'desc'},take:100});
  await tx.auditEvent.create({data:{actor,action:'risk.case.read',target:id,detail:{purpose:q.purpose}}});
  return {case:c,evidence,history,synthetic:true};
 });}
 async mutate(actor:string,id:string,q:Mutation,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  const permission=q.action==='assign'||q.action==='escalate'?'risk:case:assign':q.action==='verify'||q.action==='dismiss'||q.action==='resolve'||q.action==='close'||q.action==='reopen'?'risk:case:verify':'risk:case:work';
  await this.risk.authorise(tx,actor,q,permission);const c=await this.find(tx,id,q);
  if(c.version!==q.expectedVersion)throw new ConflictException('Stale case version');
  if(q.rationale.trim().length<5)throw new BadRequestException('Rationale required');
  let next=c.state;const data:Prisma.RiskCaseUncheckedUpdateManyInput={version:{increment:1}};
  const independent=['verify','dismiss','resolve','close','reopen'].includes(q.action);
  if(q.action==='assign'){
   if(terminal.includes(c.state)||!q.ownerId||!q.dueAt)throw new BadRequestException('Active case, owner and due date required');
   const due=new Date(q.dueAt);if(!Number.isFinite(+due)||due<=new Date())throw new BadRequestException('Future deadline required');
   await this.risk.authorise(tx,q.ownerId,q,'risk:case:work');data.ownerId=q.ownerId;data.reviewDueAt=due;
  }else if(q.action==='escalate'){
   if(terminal.includes(c.state)||!c.ownerId||!c.reviewDueAt||c.reviewDueAt>new Date()||c.escalationLevel>=3)throw new ConflictException('Escalation requires overdue active assigned case');
   if(!q.ownerId||q.ownerId===c.ownerId||!q.dueAt)throw new BadRequestException('New authorised owner and deadline required');
   const due=new Date(q.dueAt);if(!Number.isFinite(+due)||due<=new Date())throw new BadRequestException('Future deadline required');
   await this.risk.authorise(tx,q.ownerId,q,'risk:case:work');data.ownerId=q.ownerId;data.reviewDueAt=due;data.escalationLevel={increment:1};
  }else{
   try{next=riskNext(c.state,q.action as RiskAction);}catch{throw new ConflictException('Invalid case transition');}
   if(independent&&(!c.ownerId||c.ownerId===actor))throw new ForbiddenException('Independent case reviewer required');
   if(!independent&&c.ownerId!==actor)throw new ForbiddenException('Assigned case worker required');
   if(q.action==='verify'||q.action==='dismiss'||q.action==='resolve'){
    if(!q.evidenceId)throw new BadRequestException('Evidence reference required');
    const e=await tx.riskEvaluation.findUnique({where:{id:q.evidenceId},include:{ruleVersion:true,indicator:{include:{publication:true}}}});
    if(!e||e.ruleVersion.ruleId!==c.ruleId||e.indicator.institutionId!==c.institutionId||e.indicator.periodId!==c.periodId||e.indicator.dimensionKey!==c.dimensionKey||e.indicator.purpose!==q.purpose||!e.indicator.publication.synthetic)throw new BadRequestException('Incompatible evidence');
    if(q.action==='resolve'){const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});if(e.result!=='CLEAR'||e.indicator.publicationId!==latest?.id||e.ruleVersion.state!=='APPROVED')throw new ConflictException('Latest clear evidence under active rule required');
     const now=new Date();
     const lineage=await tx.analyticalLineage.findMany({where:{indicatorId:e.indicatorId},include:{fact:{include:{snapshot:{include:{batch:{include:{source:true}}}}}}},take:10001});
     if(!lineage.length||lineage.length>10000||e.ruleVersion.maxAgeHours===null||lineage.some(l=>{const b=l.fact.snapshot.batch,s=b.source,age=(+now-+l.fact.snapshot.observedAt)/3600000;return !b.synthetic||b.state!=='PUBLISHED'||b.purpose!==q.purpose||!s.code.startsWith('DEMO-')||!s.enabled||s.sensitivity!=='INTERNAL'||!s.domains.includes(q.domain)||!s.allowedPurposes.includes(q.purpose)||s.refreshHours===null||age<0||age>s.refreshHours||age>e.ruleVersion.maxAgeHours!;}))throw new ConflictException('Clear evidence is no longer eligible or fresh');}
    else if(e.caseId!==id||e.result!=='BREACH')throw new BadRequestException('Case breach evidence required');
   }
   if(q.action==='close'&&await tx.intervention.count({where:{caseId:id,state:{notIn:['CLOSED','CANCELLED','REJECTED']}}}))throw new ConflictException('Open interventions remain');
   data.state=next;data.closedAt=next==='CLOSED'||next==='DISMISSED'?new Date():null;
  }
  const updated=await tx.riskCase.updateMany({where:{id,version:q.expectedVersion},data});if(updated.count!==1)throw new ConflictException('Concurrent update');
  await tx.riskCaseTransition.create({data:{caseId:id,sequence:c.version+1,fromState:c.state,toState:next,action:q.action.toUpperCase(),actorId:actor,rationale:q.rationale}});
  await tx.auditEvent.create({data:{actor,action:'risk.case.'+q.action,target:id,detail:{version:c.version+1,evidenceId:q.evidenceId??null,ownerId:q.ownerId??null,rationale:q.rationale}}});
  await tx.outboxEvent.create({data:{eventType:'risk.case.changed',aggregateType:'RiskCase',aggregateId:id,aggregateVersion:c.version+1,payload:{caseId:id,action:q.action,synthetic:true}}});
  if(q.action==='assign'||q.action==='escalate')await tx.notificationRecord.create({data:{recipientId:q.ownerId!,eventKey:id+':'+(c.version+1),channel:'IN_APP',templateCode:'RISK_CASE_ASSIGNED',safePayload:{caseId:id},state:'DELIVERED',deliveredAt:new Date()}});
  return {id,state:next,version:c.version+1,synthetic:true};
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
}
@ApiTags('risk-cases') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('risk/cases')
export class RiskCaseController{
 constructor(private service:RiskCaseService){}
 @Get() list(@Req() r:ActorRequest,@Query() q:Queue){return this.service.list(r.actor,q);}
 @Get('notifications') notifications(@Req() r:ActorRequest,@Query() q:RiskScope){return this.service.notifications(r.actor,q);}
 @Post('notifications/:id/read') read(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:RiskScope){return this.service.markRead(r.actor,id,q);}
 @Get(':id') detail(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:RiskScope){return this.service.detail(r.actor,id,q);}
 @Post(':id/actions') mutate(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Mutation){return this.service.mutate(r.actor,id,q);}
}
