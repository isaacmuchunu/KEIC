import {Prisma,Domain,QaVisitState} from '@prisma/client';
import {BadRequestException,ConflictException,NotFoundException,ForbiddenException} from '@nestjs/common';
import {ArrayMaxSize,ArrayMinSize,IsArray,IsBoolean,IsIn,IsInt,IsISO8601,IsOptional,IsString,IsUUID,Length,Matches,Max,Min,ValidateNested} from 'class-validator';
import {Type} from 'class-transformer';
import {qaActions,qaPermission,qaTransitions,exactFindings,type QaAction} from './domain/qa';
export class FindingInput{
 @Matches(/^DEMO-[A-Z0-9-]{1,80}$/) standardRef:string;
 @IsIn(['LOW','MEDIUM','HIGH','CRITICAL']) severity:string;
 @IsString() @Length(5,180) title:string;
 @IsString() @Length(10,1500) observation:string;
 @Matches(/^DEMO-EVIDENCE:[a-zA-Z0-9._-]{1,100}$/) evidenceRef:string;
 @Matches(/^[a-f0-9]{64}$/) evidenceHash:string;
}
export class QaCreate{
 @IsUUID() institutionId:string;
 @IsString() @Length(5,180) title:string;
 @IsISO8601({strict:true}) visitedAt:string;
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({each:true}) @Type(()=>FindingInput) findings:FindingInput[];
}
export class PlanItem{
 @IsUUID() findingId:string;
 @IsString() @Length(10,1000) action:string;
 @IsISO8601({strict:true}) dueAt:string;
}
export class CompletionItem{
 @IsUUID() findingId:string;
 @IsString() @Length(10,1000) description:string;
 @Matches(/^DEMO-EVIDENCE:[a-zA-Z0-9._-]{1,100}$/) evidenceRef:string;
 @Matches(/^[a-f0-9]{64}$/) evidenceHash:string;
}
export class QaMutation{
 @IsIn(qaActions) action:QaAction;
 @IsInt() @Min(0) @Max(2147483646) expectedVersion:number;
 @IsString() @Length(5,500) rationale:string;
 @IsOptional() @IsBoolean() evidenceReviewed?:boolean;
 @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({each:true}) @Type(()=>PlanItem) plan?:PlanItem[];
 @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({each:true}) @Type(()=>CompletionItem) completion?:CompletionItem[];
}
export interface QaScope{actor:string;assignmentId:string;organisationId:string;schools:string[];periodId:string;domain:Domain;purpose:string;direct:boolean;can:(p:string)=>boolean}
const where=(s:QaScope)=>({organisationId:s.organisationId,institutionId:{in:s.schools},periodId:s.periodId,domain:s.domain,purpose:s.purpose});
const scopeAudit=(s:QaScope)=>({assignmentId:s.assignmentId,domain:s.domain,purpose:s.purpose});
const include={findings:{orderBy:{id:'asc' as const}},events:{orderBy:{sequence:'asc' as const}}} satisfies Prisma.QaVisitInclude;
type Visit=Prisma.QaVisitGetPayload<{include:typeof include}>;
function detailItems(detail:Prisma.JsonValue){return detail&&typeof detail==='object'&&!Array.isArray(detail)&&Array.isArray(detail.items)?detail.items:[];}
function redactedCompletion(detail:Prisma.JsonValue){
 const items=detailItems(detail);
 return {items:items.flatMap(i=>i&&typeof i==='object'&&!Array.isArray(i)&&typeof i.findingId==='string'&&typeof i.description==='string'?[{findingId:i.findingId,description:i.description}]:[])};
}
async function find(tx:Prisma.TransactionClient,s:QaScope,id:string){
 const v=await tx.qaVisit.findFirst({where:{id,...where(s)},include});
 // Drafts and submitted inspections are not disclosed to the school until independent issuance.
 if(!v||s.direct&&['DRAFT','SUBMITTED'].includes(v.state))throw new NotFoundException();
 return v;
}
function actions(s:QaScope,v:Visit){
 const participants=new Set([v.inspectorId,...v.events.filter(e=>['submit_plan','record_completion','issue','accept_plan'].includes(e.action)).map(e=>e.actorId)]);
 return qaActions.filter(a=>{
  if(!s.can(qaPermission[a])||qaTransitions[a][0]!==v.state)return false;
  if(a==='submit')return !s.direct&&v.inspectorId===s.actor;
  if(a==='submit_plan'||a==='record_completion')return s.direct;
  if(a==='issue')return s.can('qa:evidence')&&!s.direct&&v.inspectorId!==s.actor;
  if(a==='accept_plan')return s.can('qa:evidence')&&!s.direct&&v.inspectorId!==s.actor&&!v.events.some(e=>e.action==='submit_plan'&&e.actorId===s.actor);
  if(!s.can('qa:evidence'))return false;
  return !s.direct&&!participants.has(s.actor);
 });
}
export async function qaList(tx:Prisma.TransactionClient,s:QaScope){
 const rows=await tx.qaVisit.findMany({where:{...where(s),...(s.direct?{state:{notIn:['DRAFT','SUBMITTED'] as QaVisitState[]}}:{})},select:{id:true,institutionId:true,title:true,visitedAt:true,state:true,version:true,attempt:true,_count:{select:{findings:true}}},orderBy:[{createdAt:'desc'},{id:'asc'}],take:101});
 const institutions=await tx.institution.findMany({where:{id:{in:s.schools}},select:{id:true,name:true,code:true},orderBy:{name:'asc'}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.qa.list',target:s.assignmentId,detail:scopeAudit(s)}});
 return {items:rows.slice(0,100),institutions,canCreate:!s.direct&&s.can('qa:inspect')&&s.can('qa:evidence'),truncated:rows.length>100,synthetic:true};
}
export async function qaDetail(tx:Prisma.TransactionClient,s:QaScope,id:string){
 const v=await find(tx,s,id),evidence=s.can('qa:evidence');
 const events=v.events.map(e=>({sequence:e.sequence,attempt:e.attempt,action:e.action,fromState:e.fromState,toState:e.toState,createdAt:e.createdAt,
  // Rationale and evidence-bearing detail are restricted. Schools without evidence access still see their own corrective plan and completion descriptions.
  rationale:evidence?e.rationale:null,detail:e.action==='submit_plan'?e.detail:e.action==='record_completion'&&!evidence?redactedCompletion(e.detail):evidence?e.detail:null}));
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.qa.read',target:id,detail:scopeAudit(s)}});
 return {id:v.id,institutionId:v.institutionId,title:v.title,visitedAt:v.visitedAt,state:v.state,version:v.version,attempt:v.attempt,findings:v.findings.map(f=>({id:f.id,standardRef:f.standardRef,title:f.title,severity:f.severity,observation:evidence?f.observation:null,evidenceRef:evidence?f.evidenceRef:null,evidenceHash:evidence?f.evidenceHash:null})),events,actions:actions(s,v),evidenceVisible:evidence,synthetic:true,artifactVerification:'DECLARED_HASH_NOT_BYTE_VERIFIED'};
}
export async function qaCreate(tx:Prisma.TransactionClient,s:QaScope,q:QaCreate){
 if(s.direct||!s.can('qa:inspect')||!s.can('qa:evidence')||!s.schools.includes(q.institutionId))throw new NotFoundException();
 const p=await tx.academicPeriod.findUniqueOrThrow({where:{id:s.periodId}}),visitedAt=new Date(q.visitedAt);
 if(!Number.isFinite(+visitedAt)||visitedAt<p.startsAt||visitedAt>=p.endsAt||visitedAt>new Date()||!q.title.trim()||!q.findings.length||q.findings.length>20)throw new BadRequestException('Invalid visit');
 const v=await tx.qaVisit.create({data:{organisationId:s.organisationId,institutionId:q.institutionId,periodId:s.periodId,domain:s.domain,purpose:s.purpose,inspectorId:s.actor,title:q.title.trim(),visitedAt,findings:{create:q.findings.map(f=>({...f,title:f.title.trim(),observation:f.observation.trim()}))}}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.qa.create',target:v.id,detail:scopeAudit(s)}});
 return {id:v.id,state:v.state,version:v.version,synthetic:true};
}
export async function qaMutate(tx:Prisma.TransactionClient,s:QaScope,id:string,q:QaMutation){
 const v=await find(tx,s,id);
 if(v.version!==q.expectedVersion)throw new ConflictException('Stale visit version');
 if(!actions(s,v).includes(q.action))throw new ForbiddenException('Action not authorised');
 if(v.version>=100||v.attempt>=10&&q.action==='return_for_work')throw new ConflictException('Workflow limit; controlled review required');
 if(q.action==='verify'&&q.evidenceReviewed!==true||q.action!=='verify'&&q.evidenceReviewed!==undefined||q.rationale.trim().length<5||Boolean(q.plan)!==(q.action==='submit_plan')||Boolean(q.completion)!==(q.action==='record_completion'))throw new BadRequestException('Invalid action payload');
 const ids=v.findings.map(f=>f.id),now=new Date();
 let detail:Prisma.InputJsonValue=q.action==='verify'?{evidenceReviewed:true,artifactVerification:'DECLARED_HASH_NOT_BYTE_VERIFIED'}:{};
 if(q.plan){
  if(!exactFindings(ids,q.plan.map(i=>i.findingId))||q.plan.some(i=>i.action.trim().length<10||!Number.isFinite(Date.parse(i.dueAt))||Date.parse(i.dueAt)<=+now||Date.parse(i.dueAt)>+now+366*86400000))throw new BadRequestException('Plan must cover every finding with a future deadline');
  detail={items:q.plan.map(i=>({findingId:i.findingId,action:i.action.trim(),dueAt:new Date(i.dueAt).toISOString()}))};
 }
 if(q.completion){
  if(!exactFindings(ids,q.completion.map(i=>i.findingId))||q.completion.some(i=>i.description.trim().length<10))throw new BadRequestException('Completion must cover every finding');
  const prior=v.events.filter(e=>e.action==='record_completion').flatMap(e=>detailItems(e.detail));
  if(q.completion.some(i=>prior.some(p=>p&&typeof p==='object'&&!Array.isArray(p)&&p.findingId===i.findingId&&(p.evidenceHash===i.evidenceHash||p.evidenceRef===i.evidenceRef))))throw new BadRequestException('Rework requires new evidence references and declared hashes');
  detail={items:q.completion.map(i=>({findingId:i.findingId,description:i.description.trim(),evidenceRef:i.evidenceRef,evidenceHash:i.evidenceHash})),artifactVerification:'DECLARED_HASH_NOT_BYTE_VERIFIED'};
 }
 const state=qaTransitions[q.action][1],version=v.version+1,attempt=v.attempt+(q.action==='return_for_work'?1:0);
 const changed=await tx.qaVisit.updateMany({where:{id,version:v.version,state:v.state},data:{state,version,attempt}});
 if(changed.count!==1)throw new ConflictException('Concurrent visit decision');
 await tx.qaVisitEvent.create({data:{visitId:id,sequence:version,attempt,actorId:s.actor,assignmentId:s.assignmentId,action:q.action,fromState:v.state,toState:state,rationale:q.rationale.trim(),detail}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.qa.'+q.action,target:id,detail:{...scopeAudit(s),version,attempt}}});
 return {id,state,version,synthetic:true};
}
