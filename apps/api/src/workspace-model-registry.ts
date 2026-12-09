import {Prisma,ModelEvaluation,GovernedModelVersion} from '@prisma/client';
import {BadRequestException,ConflictException,ForbiddenException,NotFoundException,HttpException} from '@nestjs/common';
import {IsUUID,IsString,Length,IsInt,Min,Max,IsIn,Matches} from 'class-validator';
import {canonical} from './domain/import-validation';
import {digest} from './workspace-scenario-baseline';
import type {ModelScope} from './workspace-model-governance';
import {forecastRead,type ForecastQuery} from './workspace-forecast';
import {assurancePolicy,validateLimits,fixedMethodScore,fairnessAudit,revisionAudit,reviewGate,type Series,type Limits} from './domain/model-assurance';
export class RegistryCreate implements Limits{
 @IsUUID() evaluationId:string;
 @IsUUID() requestId:string;
 @IsString() @Length(10,500) intendedUse:string;
 @IsString() @Length(10,500) limitations:string;
 @IsInt() @Min(0) @Max(10000) maxWapeBps:number;
 @IsInt() @Min(0) @Max(10000) maxDisparityBps:number;
 @IsInt() @Min(0) @Max(10000) maxRevisionBps:number;
}
export class RegistryDecision{
 @IsIn(['approve','reject','suspend','retire']) action:'approve'|'reject'|'suspend'|'retire';
 @IsInt() @Min(0) @Max(2) expectedRevision:number;
 @IsString() @Length(5,500) rationale:string;
 @Matches(/^[a-f0-9]{64}$/) cardDigest:string;
}
type Forecast=Awaited<ReturnType<typeof forecastRead>>;
type Evaluate=(q:ForecastQuery)=>Promise<Forecast>;
const scope=(s:ModelScope)=>({organisationId:s.organisationId,rootId:s.rootId,periodId:s.periodId,domain:s.domain,purpose:s.purpose});
const audit=(s:ModelScope)=>({assignmentId:s.assignmentId,...scope(s)});
const query=(r:ModelEvaluation,publicationVersion=r.publicationVersion):ForecastQuery=>({rootId:r.rootId,periodId:r.periodId,domain:r.domain,purpose:r.purpose,publicationVersion,metric:r.metric,dimensions:r.dimensions,measure:r.measure as ForecastQuery['measure'],historyYears:r.historyYears});
function asSeries(v:Forecast):Series|null{
 if(!('holdout' in v)||!v.holdout||!('measurementSupportDigest' in v)||!v.measurementSupportDigest||!('lineageDigest' in v)||!v.lineageDigest)return null;
 return {method:v.method,observations:v.observations,measurementSupportDigest:v.measurementSupportDigest,lineageDigest:v.lineageDigest};
}
async function optionalEvaluate(q:ForecastQuery,evaluate:Evaluate){try{return await evaluate(q);}catch(e){if(e instanceof HttpException&&[400,403,404,409,503].includes(e.getStatus()))return null;throw e;}}
async function groupAudit(r:ModelEvaluation,version:number,series:Series,limits:Limits,evaluate:Evaluate){
 if(r.measure!=='ENROLMENT')return fairnessAudit(series.method,false,{M:null,F:null},limits);
 const dims=JSON.parse(r.dimensions) as Record<string,string>;
 // Fixed method applied to separate aggregate sex series; never infer protected individual attributes.
 if(!dims.gradeCode)return fairnessAudit(series.method,true,{M:null,F:null},limits);
 const group=async(sexCode:string)=>{const result=await optionalEvaluate({...query(r,version),dimensions:canonical({...dims,sexCode})},evaluate);return result?asSeries(result):null;};
 return fairnessAudit(series.method,true,{M:await group('M'),F:await group('F')},limits);
}
const limitsOf=(q:Limits)=>({maxWapeBps:q.maxWapeBps,maxDisparityBps:q.maxDisparityBps,maxRevisionBps:q.maxRevisionBps});
async function buildCard(r:ModelEvaluation,q:RegistryCreate,evaluate:Evaluate){
 if(r.state!=='APPROVED'||digest(r.evidence)!==r.evidenceDigest)throw new ConflictException('Approved intact evaluation required');
 const value=await evaluate(query(r)),series=asSeries(value);
 if(!series||value.status!=='EXPLORATORY_PROJECTION'||digest(value)!==r.evidenceDigest)throw new ConflictException('Current reproducible baseline required');
 const limits=limitsOf(q);try{validateLimits(limits);}catch{throw new BadRequestException('Invalid assurance limits');}
 const score=fixedMethodScore(series,series.method),fairness=await groupAudit(r,r.publicationVersion,series,limits,evaluate);
 return {policyVersion:assurancePolicy,forecastPolicyVersion:r.policyVersion,evaluationId:r.id,evidenceDigest:r.evidenceDigest,publicationVersion:r.publicationVersion,method:series.method,dimensions:JSON.parse(r.dimensions),measure:r.measure,historyYears:r.historyYears,validationMode:'RETROSPECTIVE_NOT_POINT_IN_TIME',intendedUse:q.intendedUse.trim(),limitations:q.limitations.trim(),prohibitedUse:['Individual learner decisions','Automatic budget, staffing or resource actions','Production model activation'],explanation:series.method==='NAIVE'?'Next value equals latest observed value.':'Next value equals latest value plus the mean annual endpoint change; negative estimates are clipped to zero.',limits,score,fairness,reviewEligible:reviewGate(score,fairness,limits),lineageDigest:series.lineageDigest,measurementSupportDigest:series.measurementSupportDigest};
}
type Card=Awaited<ReturnType<typeof buildCard>>;
const metadata=(r:GovernedModelVersion&{evaluation:ModelEvaluation})=>({id:r.id,evaluationId:r.evaluationId,title:r.evaluation.title,measure:r.evaluation.measure,familyKey:r.familyKey,release:r.release,state:r.state,revision:r.revision,cardDigest:r.cardDigest,publicationVersion:r.evaluation.publicationVersion,createdAt:r.createdAt});
async function find(tx:Prisma.TransactionClient,s:ModelScope,id:string){const r=await tx.governedModelVersion.findFirst({where:{id,evaluation:scope(s)},include:{evaluation:true,events:{orderBy:{sequence:'asc'}}}});if(!r)throw new NotFoundException();return r;}
function actions(s:ModelScope,r:GovernedModelVersion&{evaluation:ModelEvaluation}){
 const independent=r.authorId!==s.actor&&r.evaluation.authorId!==s.actor;
 return r.state==='DRAFT'&&independent&&s.can('model:review')?['approve','reject']:r.state==='APPROVED'&&s.can('model:suspend')?['suspend','retire']:r.state==='SUSPENDED'&&s.can('model:suspend')?['retire']:[];
}
async function verifiedCard(r:GovernedModelVersion&{evaluation:ModelEvaluation},evaluate:Evaluate){
 if(digest(r.card)!==r.cardDigest)throw new ConflictException('Model card integrity mismatch');
 const card=r.card as unknown as Card;
 const reconstructed=await buildCard(r.evaluation,{evaluationId:r.evaluationId,requestId:r.requestId,intendedUse:card.intendedUse,limitations:card.limitations,...card.limits},evaluate);
 if(digest(reconstructed)!==r.cardDigest)throw new ConflictException('Model card evidence changed');return reconstructed;
}
export async function registryList(tx:Prisma.TransactionClient,s:ModelScope){
 const rows=await tx.governedModelVersion.findMany({where:{evaluation:scope(s)},include:{evaluation:true},orderBy:[{createdAt:'desc'},{id:'asc'}],take:101});
 const candidates=s.can('model:draft')?await tx.modelEvaluation.findMany({where:{...scope(s),state:'APPROVED',governedVersion:{is:null}},select:{id:true,title:true,measure:true,publicationVersion:true},orderBy:{createdAt:'desc'},take:100}):[];
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.registry.list',target:s.rootId,detail:audit(s)}});
 return {items:rows.slice(0,100).map(metadata),candidates,truncated:rows.length>100,canCreate:s.can('model:draft'),canMonitor:s.can('model:monitor'),synthetic:true,operationalAction:false};
}
export async function registryCreate(tx:Prisma.TransactionClient,s:ModelScope,q:RegistryCreate,evaluate:Evaluate){
 if(!s.can('model:draft'))throw new NotFoundException();
 if(q.intendedUse.trim().length<10||q.limitations.trim().length<10)throw new BadRequestException('Intended use and limitations required');
 const evaluation=await tx.modelEvaluation.findFirst({where:{id:q.evaluationId,...scope(s)}});if(!evaluation)throw new NotFoundException();
 const card=await buildCard(evaluation,q,evaluate),cardDigest=digest(card);
 const prior=await tx.governedModelVersion.findUnique({where:{authorId_requestId:{authorId:s.actor,requestId:q.requestId}},include:{evaluation:true}});
 if(prior){if(prior.evaluationId!==evaluation.id||prior.cardDigest!==cardDigest)throw new ConflictException('Request conflict');return {...metadata(prior),synthetic:true};}
 const familyKey=digest({...scope(s),metric:evaluation.metric,dimensions:JSON.parse(evaluation.dimensions),measure:evaluation.measure});
 // Exact target and period family; only terminal versions may be superseded.
 const previous=await tx.governedModelVersion.findFirst({where:{familyKey},orderBy:{release:'desc'}});
 if(previous&&!['RETIRED','REJECTED'].includes(previous.state))throw new ConflictException('Retire or reject existing version first');
 if(await tx.governedModelVersion.findUnique({where:{evaluationId:evaluation.id}}))throw new ConflictException('Evaluation already registered');
 const r=await tx.governedModelVersion.create({data:{evaluationId:evaluation.id,familyKey,release:(previous?.release??0)+1,authorId:s.actor,requestId:q.requestId,card:card as unknown as Prisma.InputJsonValue,cardDigest},include:{evaluation:true}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.registry.create',target:r.id,detail:{...audit(s),familyKey,release:r.release,cardDigest}}});
 return {...metadata(r),synthetic:true};
}
export async function registryDetail(tx:Prisma.TransactionClient,s:ModelScope,id:string,evaluate:Evaluate){
 const r=await find(tx,s,id);let card:Card|null=null;
 try{card=await verifiedCard(r,evaluate);}catch(e){if(!(e instanceof HttpException)||![400,403,404,409,503].includes(e.getStatus()))throw e;}
 const checks=await tx.governedModelCheck.findMany({where:{modelId:id},orderBy:[{createdAt:'desc'},{id:'asc'}],take:20,select:{id:true,modelRevision:true,publicationVersion:true,status:true,evidenceDigest:true,createdAt:true}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.registry.read',target:id,detail:{...audit(s),cardDigest:r.cardDigest}}});
 return {...metadata(r),card,actions:actions(s,r).filter(a=>a!=='approve'||card?.reviewEligible===true),canMonitor:s.can('model:monitor'),checks,events:r.events.map(e=>({sequence:e.sequence,action:e.action,rationale:e.rationale,createdAt:e.createdAt})),synthetic:true,operationalAction:false};
}
export async function registryDecide(tx:Prisma.TransactionClient,s:ModelScope,id:string,q:RegistryDecision,evaluate:Evaluate){
 const r=await find(tx,s,id);
 if(r.revision!==q.expectedRevision||r.cardDigest!==q.cardDigest)throw new ConflictException('Stale model version');
 if(!actions(s,r).includes(q.action))throw new ForbiddenException('Decision not authorised');
 if(q.rationale.trim().length<5)throw new BadRequestException('Rationale required');
 if(q.action==='approve'&&!(await verifiedCard(r,evaluate)).reviewEligible)throw new ConflictException('Assurance gate failed');
 const state=q.action==='approve'?'APPROVED':q.action==='reject'?'REJECTED':q.action==='suspend'?'SUSPENDED':'RETIRED',revision=r.revision+1;
 if((await tx.governedModelVersion.updateMany({where:{id,state:r.state,revision:r.revision},data:{state,revision}})).count!==1)throw new ConflictException('Concurrent decision');
 await tx.governedModelEvent.create({data:{modelId:id,sequence:revision,actorId:s.actor,assignmentId:s.assignmentId,action:q.action,rationale:q.rationale.trim()}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.registry.'+q.action,target:id,detail:{...audit(s),revision,cardDigest:r.cardDigest}}});
 return {id,state,revision,synthetic:true,operationalAction:false};
}
export async function registryMonitor(tx:Prisma.TransactionClient,s:ModelScope,id:string,evaluate:Evaluate){
 if(!s.can('model:monitor'))throw new NotFoundException();
 const r=await find(tx,s,id),latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'},select:{version:true}});
 if(!latest)throw new NotFoundException();
 let status='UNAVAILABLE',reason='CURRENT_EVIDENCE_UNAVAILABLE',diagnostics:unknown=null;
 if(r.state!=='APPROVED'||r.evaluation.state!=='APPROVED'){status='INACTIVE';reason='REVIEW_DESIGNATION_NOT_ACTIVE';}
 else if(digest(r.card)!==r.cardDigest||digest(r.evaluation.evidence)!==r.evaluation.evidenceDigest){reason='INTEGRITY_MISMATCH';}
 else{
  const card=r.card as unknown as Card,original=asSeries(r.evaluation.evidence as unknown as Forecast),current=await optionalEvaluate(query(r.evaluation,latest.version),evaluate),series=current?asSeries(current):null;
  if(original&&series){
   const revision=revisionAudit(original,series,card.limits),fairness=await groupAudit(r.evaluation,latest.version,{...series,method:original.method},card.limits,evaluate);
   diagnostics={revision,fairness,method:original.method,currentLineageDigest:series.lineageDigest,validationMode:'REVISED_MATCHED_HISTORY_NOT_LIVE_DRIFT'};
   if(revision.status==='INCOMPARABLE'){reason='MEASUREMENT_SUPPORT_CHANGED';}
   else if(revision.status==='WITHIN_LIMIT'&&['NOT_APPLICABLE','WITHIN_LIMIT'].includes(fairness.status)&&latest.version===r.evaluation.publicationVersion&&digest(current)===r.evaluation.evidenceDigest){status='CURRENT';reason='REFERENCE_REPRODUCED';}
   else{status='REVIEW_REQUIRED';reason=latest.version!==r.evaluation.publicationVersion?'PUBLICATION_SUPERSEDED':'ASSURANCE_OR_EVIDENCE_CHANGED';}
  }
 }
 const evidence={policyVersion:assurancePolicy,status,reason,diagnostics,modelId:id,modelRevision:r.revision,publicationVersion:latest.version,cardDigest:r.cardDigest};
 const evidenceDigest=digest(evidence),check=await tx.governedModelCheck.create({data:{modelId:id,actorId:s.actor,assignmentId:s.assignmentId,modelRevision:r.revision,publicationVersion:latest.version,status,evidence:evidence as Prisma.InputJsonValue,evidenceDigest}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.registry.monitor',target:id,detail:{...audit(s),checkId:check.id,status,evidenceDigest}}});
 return {...evidence,id:check.id,evidenceDigest,synthetic:true,operationalAction:false};
}
