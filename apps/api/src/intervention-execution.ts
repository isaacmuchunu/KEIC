import {Controller,Post,Get,Body,Query,Param,Req,UseGuards,Injectable,ConflictException,ForbiddenException,BadRequestException,NotFoundException,ParseUUIDPipe} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Prisma} from '@prisma/client';
import {IsUUID,IsInt,Min,Max,IsIn,IsString,Length,Matches,IsArray,ArrayMinSize,ArrayMaxSize,ValidateNested,IsOptional} from 'class-validator';
import {Type} from 'class-transformer';
import {AuthGuard,ActorRequest} from './auth';
import {RiskService,RiskScope} from './risk';
import {InterventionService} from './interventions';
import {approvalStages} from './domain/intervention';
export class Versioned extends RiskScope{
 @IsInt() @Min(0) @Max(2147483646) expectedVersion:number;
 @IsString() @Length(5,500) rationale:string;
}
class Assignment{
 @IsInt() @Min(1) @Max(20) milestoneKey:number;
 @IsUUID() assigneeId:string;
}
export class Assign extends Versioned{
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({each:true}) @Type(()=>Assignment) assignments:Assignment[];
}
export class TaskAction extends Versioned{
 @IsInt() @Min(0) @Max(2147483646) taskVersion:number;
 @IsIn(['start','complete']) action:'start'|'complete';
}
export class Evidence extends Versioned{
 @IsInt() @Min(0) @Max(2147483646) taskVersion:number;
 @IsString() @Matches(/^DEMO-EVIDENCE:[A-Za-z0-9_-]{3,100}$/) artifactRef:string;
 @IsString() @Matches(/^[a-f0-9]{64}$/) artifactHash:string;
 @IsString() @Length(10,1000) description:string;
}
@Injectable()
export class InterventionExecutionService{
 constructor(private risk:RiskService,private interventions:InterventionService){}
 async assign(actor:string,id:string,q:Assign,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'intervention:assign');const {i,c,p}=await this.interventions.scoped(tx,id,q);
  if(i.version!==q.expectedVersion||i.state!=='APPROVED'||c.state!=='VERIFIED'||!i.deadline||i.deadline<=new Date())throw new ConflictException('Current approved intervention required');
  if(p.estimatedCost===null||approvalStages(p.estimatedCost).some(stage=>!p.decisions.some(d=>d.stage===stage&&d.decision==='APPROVE')))throw new ConflictException('Incomplete stage approval');
  const plan=p.actionPlan as {milestones:{key:number;title:string;dueAt:string}[]};
  if(!Array.isArray(q.assignments)||q.assignments.length!==plan.milestones.length||new Set(q.assignments.map(a=>a.milestoneKey)).size!==plan.milestones.length)throw new BadRequestException('Assign every approved milestone exactly once');
  for(const m of plan.milestones){
   const a=q.assignments.find(a=>a.milestoneKey===m.key),due=new Date(m.dueAt);
   if(!a||!Number.isFinite(+due)||due<=new Date()||due>i.deadline)throw new BadRequestException('Invalid or expired milestone');
   await this.risk.authorise(tx,a.assigneeId,q,'intervention:work');
   const task=await tx.interventionTask.create({data:{interventionId:id,proposalId:p.id,milestoneKey:m.key,title:m.title,assigneeId:a.assigneeId,dueAt:due}});
   await tx.notificationRecord.create({data:{recipientId:a.assigneeId,eventKey:'intervention:'+task.id,channel:'IN_APP',templateCode:'INTERVENTION_TASK_ASSIGNED',safePayload:{interventionId:id,taskId:task.id},state:'DELIVERED',deliveredAt:new Date()}});
  }
  return this.interventions.transition(tx,id,i.version,i.state,'ASSIGNED','ASSIGNED',actor,q.rationale);
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async task(actor:string,id:string,taskId:string,q:TaskAction,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'intervention:work');const {i,c,p}=await this.interventions.scoped(tx,id,q);
  const t=await tx.interventionTask.findUnique({where:{id:taskId}});
  if(!t||t.interventionId!==id||t.proposalId!==p.id)throw new NotFoundException();
  if(t.assigneeId!==actor)throw new ForbiddenException('Assigned worker required');
  if(i.version!==q.expectedVersion||t.version!==q.taskVersion||!['ASSIGNED','IN_PROGRESS'].includes(i.state)||c.state!=='VERIFIED')throw new ConflictException('Stale or inactive intervention');
  if(q.action==='start'&&t.state!=='PENDING'||q.action==='complete'&&t.state!=='IN_PROGRESS')throw new ConflictException('Invalid task transition');
  if(q.action==='complete'&&!await tx.interventionEvidence.count({where:{interventionId:id,taskId,submittedBy:actor,attempt:t.attempt}}))throw new ConflictException('Implementation evidence required');
  const state=q.action==='start'?'IN_PROGRESS':'COMPLETED';
  const changed=await tx.interventionTask.updateMany({where:{id:taskId,version:t.version,state:t.state},data:{state,version:{increment:1},completedAt:state==='COMPLETED'?new Date():null}});
  if(changed.count!==1)throw new ConflictException('Concurrent task mutation');
  const result=await this.interventions.transition(tx,id,i.version,i.state,'IN_PROGRESS','TASK_'+q.action.toUpperCase(),actor,q.rationale);
  await tx.auditEvent.create({data:{actor,action:'intervention.task.'+q.action,target:taskId,detail:{interventionId:id,version:t.version+1}}});
  return {...result,taskId,taskState:state,taskVersion:t.version+1};
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async evidence(actor:string,id:string,taskId:string,q:Evidence,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'intervention:work');const {i,c,p}=await this.interventions.scoped(tx,id,q);
  const t=await tx.interventionTask.findUnique({where:{id:taskId}});
  if(!t||t.interventionId!==id||t.proposalId!==p.id)throw new NotFoundException();
  if(t.assigneeId!==actor)throw new ForbiddenException('Assigned worker required');
  if(i.version!==q.expectedVersion||t.version!==q.taskVersion||i.state!=='IN_PROGRESS'||t.state!=='IN_PROGRESS'||c.state!=='VERIFIED')throw new ConflictException('Stale or inactive task');
  if(!/^DEMO-EVIDENCE:[A-Za-z0-9_-]{3,100}$/.test(q.artifactRef)||!/^[a-f0-9]{64}$/.test(q.artifactHash)||q.description.trim().length<10)throw new BadRequestException('Synthetic evidence reference and SHA-256 required');
  if(await tx.interventionEvidence.findFirst({where:{interventionId:id,taskId,attempt:t.attempt,artifactHash:q.artifactHash}}))throw new ConflictException('Duplicate evidence hash');
  if(await tx.interventionEvidence.count({where:{interventionId:id,taskId,attempt:t.attempt}})>=20)throw new ConflictException('Evidence limit');
  const e=await tx.interventionEvidence.create({data:{interventionId:id,taskId,attempt:t.attempt,artifactRef:q.artifactRef,artifactHash:q.artifactHash,description:q.description,sensitivity:'INTERNAL',submittedBy:actor}});
  const changed=await tx.interventionTask.updateMany({where:{id:taskId,version:t.version},data:{version:{increment:1}}});if(changed.count!==1)throw new ConflictException('Concurrent task mutation');
  const result=await this.interventions.transition(tx,id,i.version,i.state,i.state,'EVIDENCE_RECORDED',actor,q.rationale);
  return {...result,evidenceId:e.id,taskVersion:t.version+1,artifactVerification:'DECLARED_HASH_NOT_BYTE_VERIFIED'};
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async complete(actor:string,id:string,q:Versioned,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  await this.risk.authorise(tx,actor,q,'intervention:assign');const {i,c,p}=await this.interventions.scoped(tx,id,q);
  if(i.version!==q.expectedVersion||i.state!=='IN_PROGRESS'||c.state!=='VERIFIED')throw new ConflictException('Active intervention required');
  const tasks=await tx.interventionTask.findMany({where:{interventionId:id,proposalId:p.id},include:{evidence:true}});
  const plan=p.actionPlan as {milestones:{key:number}[]};
  if(tasks.length!==plan.milestones.length||tasks.some(t=>t.state!=='COMPLETED'||!t.evidence.some(e=>e.attempt===t.attempt))||plan.milestones.some(m=>!tasks.some(t=>t.milestoneKey===m.key)))throw new ConflictException('Every approved milestone must be completed with evidence');
  return this.interventions.transition(tx,id,i.version,i.state,'AWAITING_VERIFICATION','IMPLEMENTATION_COMPLETED',actor,q.rationale);
 };return existingTx?work(existingTx):this.risk.run(actor,work);}
 async read(actor:string,id:string,q:RiskScope){return this.risk.run(actor,async tx=>{
  await this.risk.authorise(tx,actor,q,'intervention:read');await this.interventions.scoped(tx,id,q);
  const tasks=await tx.interventionTask.findMany({where:{interventionId:id},include:{evidence:{where:{sensitivity:'INTERNAL'},orderBy:{submittedAt:'asc'}}},orderBy:{milestoneKey:'asc'},take:100});
  await tx.auditEvent.create({data:{actor,action:'intervention.tasks.read',target:id,detail:{count:tasks.length}}});
  return {tasks:tasks.map(t=>({...t,overdue:t.state!=='COMPLETED'&&t.state!=='CANCELLED'&&t.dueAt<new Date()})),synthetic:true,evidenceVerification:'DECLARED_METADATA_ONLY'};
 });}
}
@ApiTags('intervention-execution') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('interventions')
export class InterventionExecutionController{
 constructor(private service:InterventionExecutionService){}
 @Post(':id/assign') assign(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Assign){return this.service.assign(r.actor,id,q);}
 @Get(':id/tasks') read(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:RiskScope){return this.service.read(r.actor,id,q);}
 @Post(':id/tasks/:taskId/actions') task(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Param('taskId',ParseUUIDPipe) tid:string,@Body() q:TaskAction){return this.service.task(r.actor,id,tid,q);}
 @Post(':id/tasks/:taskId/evidence') evidence(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Param('taskId',ParseUUIDPipe) tid:string,@Body() q:Evidence){return this.service.evidence(r.actor,id,tid,q);}
 @Post(':id/complete') complete(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Versioned){return this.service.complete(r.actor,id,q);}
}
