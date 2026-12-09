import {Prisma,Domain,ModelEvaluation} from '@prisma/client';
import {BadRequestException,ConflictException,ForbiddenException,NotFoundException,HttpException} from '@nestjs/common';
import {IsString,IsUUID,IsIn,IsInt,Min,Max,Length,Matches,IsArray,ArrayMinSize,ArrayMaxSize,ArrayUnique} from 'class-validator';
import {ForecastOptions,type ForecastQuery,forecastRead} from './workspace-forecast';
import {digest} from './workspace-scenario-baseline';
export class ModelCreate extends ForecastOptions{
 @IsString() @Length(5,120) title:string;
 @IsUUID() requestId:string;
 @Matches(/^[a-f0-9]{64}$/) evidenceDigest:string;
}
export class ModelDecision{
 @IsIn(['submit','approve','reject','suspend']) action:'submit'|'approve'|'reject'|'suspend';
 @IsInt() @Min(0) @Max(2) expectedVersion:number;
 @IsString() @Length(5,500) rationale:string;
}
export class ModelMonitorRequest{
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ArrayUnique() @IsUUID(undefined,{each:true}) evaluationIds:string[];
}
export interface ModelScope{actor:string;assignmentId:string;organisationId:string;rootId:string;periodId:string;domain:Domain;purpose:string;can:(p:string)=>boolean}
type Forecast=Awaited<ReturnType<typeof forecastRead>>;
type Evaluate=(q:ForecastQuery)=>Promise<Forecast>;
const scope=(s:ModelScope)=>({organisationId:s.organisationId,rootId:s.rootId,periodId:s.periodId,domain:s.domain,purpose:s.purpose});
const select={id:true,title:true,measure:true,metric:true,policyVersion:true,publicationVersion:true,state:true,version:true,evidenceDigest:true,createdAt:true} satisfies Prisma.ModelEvaluationSelect;
const audit=(s:ModelScope)=>({assignmentId:s.assignmentId,rootId:s.rootId,domain:s.domain,purpose:s.purpose});
async function find(tx:Prisma.TransactionClient,s:ModelScope,id:string){const r=await tx.modelEvaluation.findFirst({where:{id,...scope(s)},include:{events:{orderBy:{sequence:'asc'}}}});if(!r)throw new NotFoundException();return r;}
const query=(r:ModelEvaluation):ForecastQuery=>({rootId:r.rootId,periodId:r.periodId,domain:r.domain,purpose:r.purpose,publicationVersion:r.publicationVersion,metric:r.metric,dimensions:r.dimensions,measure:r.measure as ForecastQuery['measure'],historyYears:r.historyYears});
function actions(s:ModelScope,r:ModelEvaluation){return r.state==='DRAFT'&&r.authorId===s.actor&&s.can('model:draft')?['submit']:r.state==='SUBMITTED'&&r.authorId!==s.actor&&s.can('model:review')?['approve','reject']:r.state==='APPROVED'&&s.can('model:suspend')?['suspend']:[];}
async function recheck(r:ModelEvaluation,evaluate:Evaluate){
 if(digest(r.evidence)!==r.evidenceDigest)throw new ConflictException('Stored evaluation integrity mismatch');
 const value=await evaluate(query(r));if(digest(value)!==r.evidenceDigest)throw new ConflictException('Current evidence differs');
 return value;
}
export async function modelMonitor(tx:Prisma.TransactionClient,s:ModelScope,q:ModelMonitorRequest,evaluate:Evaluate){
 if(!s.can('model:monitor'))throw new NotFoundException();
 if(!Array.isArray(q.evaluationIds)||q.evaluationIds.length<1||q.evaluationIds.length>10||new Set(q.evaluationIds).size!==q.evaluationIds.length)throw new BadRequestException('Select one to ten distinct evaluations');
 const records=await tx.modelEvaluation.findMany({where:{...scope(s),id:{in:q.evaluationIds}},orderBy:{id:'asc'}});
 if(records.length!==q.evaluationIds.length)throw new NotFoundException();
 const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'},select:{version:true}});
 const checks=[];
 for(const r of records){
  let status='REVALIDATION_REQUIRED',reason='EVIDENCE_NOT_CURRENT';
  if(r.state==='SUSPENDED'){status='SUSPENDED';reason='REVIEW_DESIGNATION_WITHDRAWN';}
  else if(r.state!=='APPROVED'){status='NOT_APPROVED';reason='INDEPENDENT_APPROVAL_REQUIRED';}
  else if(!latest||r.publicationVersion!==latest.version){reason='PUBLICATION_SUPERSEDED';}
  else{
   try{const v=await recheck(r,evaluate);status=v.status==='EXPLORATORY_PROJECTION'?'BASELINE_GATE_PASSED':'BASELINE_GATE_FAILED';reason=status==='BASELINE_GATE_PASSED'?'EVIDENCE_REPRODUCED':'BASELINE_UNDERPERFORMANCE';}
   catch(e){if(!(e instanceof HttpException)||![400,403,404,409,503].includes(e.getStatus()))throw e;}
  }
  const check=await tx.modelMonitoringCheck.create({data:{evaluationId:r.id,actorId:s.actor,assignmentId:s.assignmentId,evaluationVersion:r.version,publicationVersion:latest?.version??null,status,reason,evidenceDigest:r.evidenceDigest}});
  checks.push({id:check.id,evaluationId:r.id,title:r.title,version:r.version,status,reason,publicationVersion:check.publicationVersion,checkedAt:check.createdAt});
 }
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.model.portfolio_monitor',target:s.rootId,detail:{...audit(s),checks:checks.map(c=>({id:c.id,evaluationId:c.evaluationId,status:c.status})),publicationVersion:latest?.version??null}}});
 return {checks,synthetic:true,operationalAction:false};
}
export async function modelList(tx:Prisma.TransactionClient,s:ModelScope){
 const items=await tx.modelEvaluation.findMany({where:scope(s),orderBy:[{createdAt:'desc'},{id:'asc'}],take:101,select});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.model.list',target:s.rootId,detail:audit(s)}});
 return {items:items.slice(0,100),truncated:items.length>100,canCreate:s.can('model:draft'),canMonitor:s.can('model:monitor'),synthetic:true};
}
export async function modelCreate(tx:Prisma.TransactionClient,s:ModelScope,q:ForecastQuery&ModelCreate,evaluate:Evaluate){
 if(!s.can('model:draft'))throw new NotFoundException();if(q.title.trim().length<5)throw new BadRequestException('Title required');
 const value=await evaluate(q),evidenceDigest=digest(value);
 if(evidenceDigest!==q.evidenceDigest)throw new ConflictException('Evaluation changed; rerun');
 if(!('holdout' in value)||!value.holdout)throw new ConflictException('No evaluable history');
 const existing=await tx.modelEvaluation.findUnique({where:{authorId_requestId:{authorId:s.actor,requestId:q.requestId}}});
 if(existing){if(existing.evidenceDigest!==evidenceDigest||existing.title!==q.title.trim()||existing.organisationId!==s.organisationId||existing.rootId!==s.rootId||existing.periodId!==s.periodId||existing.domain!==s.domain||existing.purpose!==s.purpose)throw new ConflictException('Request conflict');return {id:existing.id,state:existing.state,version:existing.version,synthetic:true};}
 const r=await tx.modelEvaluation.create({data:{...scope(s),authorId:s.actor,requestId:q.requestId,title:q.title.trim(),metric:q.metric,dimensions:JSON.stringify(value.dimensions),measure:q.measure,historyYears:q.historyYears,policyVersion:value.policy.version,publicationVersion:q.publicationVersion,evidence:value as unknown as Prisma.InputJsonValue,evidenceDigest}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.model.create',target:r.id,detail:{...audit(s),evidenceDigest,policyVersion:r.policyVersion}}});return {id:r.id,state:r.state,version:r.version,synthetic:true};
}
export async function modelDetail(tx:Prisma.TransactionClient,s:ModelScope,id:string,evaluate:Evaluate){
 const r=await find(tx,s,id);let evidence:Forecast|null=null;
 try{evidence=await recheck(r,evaluate);}catch(e){if(!(e instanceof HttpException)||![400,403,404,409,503].includes(e.getStatus()))throw e;}
 const status=r.state==='SUSPENDED'?'SUSPENDED':!evidence?'REVALIDATION_REQUIRED':evidence.status==='EXPLORATORY_PROJECTION'?'BASELINE_GATE_PASSED':'BASELINE_GATE_FAILED';
 const current=actions(s,r).filter(a=>evidence||a==='reject'||a==='suspend').filter(a=>a!=='approve'||status==='BASELINE_GATE_PASSED');
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.model.monitor',target:id,detail:{...audit(s),status,evidenceDigest:r.evidenceDigest}}});
 const monitoring=await tx.modelMonitoringCheck.findMany({where:{evaluationId:r.id},orderBy:[{createdAt:'desc'},{id:'asc'}],take:20,select:{id:true,evaluationVersion:true,publicationVersion:true,status:true,reason:true,createdAt:true}});
 return {id:r.id,title:r.title,measure:r.measure,metric:r.metric,policyVersion:r.policyVersion,publicationVersion:r.publicationVersion,state:r.state,version:r.version,evidenceDigest:r.evidenceDigest,createdAt:r.createdAt,evidence,status,actions:current,monitoring,events:r.events.map(e=>({sequence:e.sequence,action:e.action,rationale:e.rationale,createdAt:e.createdAt})),synthetic:true,operationalAction:false};
}
export async function modelDecide(tx:Prisma.TransactionClient,s:ModelScope,id:string,q:ModelDecision,evaluate:Evaluate){
 const r=await find(tx,s,id);if(r.version!==q.expectedVersion)throw new ConflictException('Stale evaluation version');if(!actions(s,r).includes(q.action))throw new ForbiddenException('Decision not authorised');if(q.rationale.trim().length<5)throw new BadRequestException('Rationale required');
 if(q.action==='submit'||q.action==='approve'){const evidence=await recheck(r,evaluate);if(q.action==='approve'&&evidence.status!=='EXPLORATORY_PROJECTION')throw new ConflictException('Baseline gate failed');}
 const state=q.action==='submit'?'SUBMITTED':q.action==='approve'?'APPROVED':q.action==='suspend'?'SUSPENDED':'REJECTED',version=r.version+1;
 if((await tx.modelEvaluation.updateMany({where:{id,state:r.state,version:r.version},data:{state,version}})).count!==1)throw new ConflictException('Concurrent decision');
 await tx.modelEvaluationEvent.create({data:{evaluationId:id,sequence:version,actorId:s.actor,assignmentId:s.assignmentId,action:q.action,rationale:q.rationale.trim()}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.model.'+q.action,target:id,detail:{...audit(s),version,evidenceDigest:r.evidenceDigest}}});return {id,state,version,synthetic:true};
}
