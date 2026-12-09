import {Prisma,Domain,ScenarioRun} from '@prisma/client';
import {BadRequestException,ConflictException,ForbiddenException,NotFoundException,HttpException} from '@nestjs/common';
import {ArrayMaxSize,ArrayMinSize,IsArray,IsIn,IsInt,IsString,IsUUID,Length,Max,Min,ValidateNested,Matches} from 'class-validator';
import {Type} from 'class-transformer';
import {compare,scenarioModes,type Mode,type Assumptions,type Baseline} from './domain/scenario';
import {optimise,type AllocationPolicy} from './domain/optimisation';
import {digest,type BaselineQuery} from './workspace-scenario-baseline';
export class ScenarioMode{@IsIn(scenarioModes) mode:Mode;}
class Add{@IsUUID() institutionId:string; @IsInt() @Min(1) @Max(1000000) units:number;}
class Move{@IsUUID() fromId:string; @IsUUID() toId:string; @IsInt() @Min(1) @Max(1000000) units:number;}
class Option{
 @IsString() @Length(3,100) name:string;
 @IsInt() @Min(-5000) @Max(10000) growthBps:number;
 @IsInt() @Min(0) @Max(10000000) unitCostKes:number;
 @IsInt() @Min(0) @Max(10000000) transferCostKes:number;
 @IsArray() @ArrayMaxSize(500) @ValidateNested({each:true}) @Type(()=>Add) additions:Add[];
 @IsArray() @ArrayMaxSize(500) @ValidateNested({each:true}) @Type(()=>Move) transfers:Move[];
}
class Inputs implements Assumptions{
 @IsInt() @Min(0) @Max(1000000000000) budgetKes:number;
 @IsInt() @Min(0) @Max(1000000) maxAddedUnits:number;
 @IsInt() @Min(0) @Max(5000) growthStressBps:number;
 @IsInt() @Min(0) @Max(5000) costStressBps:number;
 @IsArray() @ArrayMinSize(2) @ArrayMaxSize(5) @ValidateNested({each:true}) @Type(()=>Option) alternatives:Option[];
}
export class ScenarioCreate extends ScenarioMode{
 @IsString() @Length(5,120) title:string;
 @Matches(/^[a-f0-9]{64}$/) baselineDigest:string;
 @ValidateNested() @Type(()=>Inputs) assumptions:Inputs;
 @IsUUID() requestId:string;
}
export class ScenarioDecision{
 @IsIn(['submit','approve','reject']) action:'submit'|'approve'|'reject';
 @IsInt() @Min(0) @Max(1) expectedVersion:number;
 @IsString() @Length(5,500) rationale:string;
}
export interface ScenarioScope{actor:string;assignmentId:string;organisationId:string;rootId:string;periodId:string;domain:Domain;purpose:string;can:(p:string)=>boolean}
type Loader=(q:BaselineQuery)=>Promise<Baseline>;
export interface OptimisationProvenance{policy:AllocationPolicy;policyVersion:string;proposalDigest:string}
function verifyOptimisation(b:Baseline,assumptions:unknown,p:OptimisationProvenance){
 try{const output=optimise(b,p.policy);if(output.status!=='PROPOSAL'||output.policyVersion!==p.policyVersion||digest(output.assumptions)!==digest(assumptions)||digest({policy:p.policy,output,baselineDigest:digest(b)})!==p.proposalDigest)throw Error();}catch{throw new ConflictException('Optimisation provenance cannot be verified');}
}
const inputHash=(title:string,baselineDigest:string,assumptions:unknown,optimisation:unknown)=>digest({title,baselineDigest,assumptions,optimisation:optimisation??null});
const scope=(s:ScenarioScope)=>({organisationId:s.organisationId,rootId:s.rootId,periodId:s.periodId,domain:s.domain,purpose:s.purpose});
const audit=(s:ScenarioScope)=>({assignmentId:s.assignmentId,domain:s.domain,purpose:s.purpose,rootId:s.rootId});
const metadataSelect={id:true,title:true,mode:true,metric:true,publicationVersion:true,state:true,version:true,baselineDigest:true,resultDigest:true,createdAt:true} satisfies Prisma.ScenarioRunSelect;
const meta=(r:Prisma.ScenarioRunGetPayload<{select:typeof metadataSelect}>)=>({id:r.id,title:r.title,mode:r.mode,metric:r.metric,publicationVersion:r.publicationVersion,state:r.state,version:r.version,baselineDigest:r.baselineDigest,resultDigest:r.resultDigest,createdAt:r.createdAt});
async function find(tx:Prisma.TransactionClient,s:ScenarioScope,id:string){const r=await tx.scenarioRun.findFirst({where:{id,...scope(s)},include:{events:{orderBy:{sequence:'asc'}}}});if(!r)throw new NotFoundException();return r;}
function actions(s:ScenarioScope,r:ScenarioRun){return r.state==='DRAFT'&&r.authorId===s.actor&&s.can('scenario:draft')?['submit']:r.state==='SUBMITTED'&&r.authorId!==s.actor&&s.can('scenario:review')?['approve','reject']:[];}
async function verified(r:ScenarioRun,load:Loader){
 const b=await load({...r,mode:r.mode as Mode});if(digest(b)!==r.baselineDigest||digest(r.baseline)!==r.baselineDigest)throw new ConflictException('Scenario baseline changed');
 if(inputHash(r.title,r.baselineDigest,r.assumptions,r.optimisation)!==r.inputDigest)throw new ConflictException('Scenario assumptions integrity mismatch');
 if(r.optimisation)verifyOptimisation(b,r.assumptions,r.optimisation as unknown as OptimisationProvenance);
 const result=compare(b,r.assumptions as unknown as Assumptions);
 if(digest(result)!==r.resultDigest||digest(r.result)!==r.resultDigest)throw new ConflictException('Scenario result integrity mismatch');
 return {baseline:b,assumptions:r.assumptions,result,optimisation:r.optimisation};
}
export async function scenarioList(tx:Prisma.TransactionClient,s:ScenarioScope){
 const rows=await tx.scenarioRun.findMany({where:scope(s),orderBy:[{createdAt:'desc'},{id:'asc'}],take:101,select:metadataSelect});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.scenario.list',target:s.rootId,detail:audit(s)}});
 return {items:rows.slice(0,100).map(meta),canCreate:s.can('scenario:draft'),synthetic:true,truncated:rows.length>100};
}
export async function scenarioDetail(tx:Prisma.TransactionClient,s:ScenarioScope,id:string,load:Loader){
 const r=await find(tx,s,id);let content:Awaited<ReturnType<typeof verified>>|null=null;
 try{content=await verified(r,load);}catch(e){if(!(e instanceof HttpException)||![400,403,404,409,503].includes(e.getStatus()))throw e;}
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.scenario.read',target:id,detail:audit(s)}});
 return {...meta(r),content,actions:actions(s,r).filter(a=>content||a==='reject'),events:r.events.map(e=>({sequence:e.sequence,action:e.action,rationale:e.rationale,createdAt:e.createdAt})),synthetic:true,operationalAction:false};
}
export async function scenarioCreate(tx:Prisma.TransactionClient,s:ScenarioScope,q:ScenarioCreate&BaselineQuery,load:Loader,provenance?:OptimisationProvenance){
 if(!s.can('scenario:draft'))throw new NotFoundException();if(!q.assumptions||q.title.trim().length<5)throw new BadRequestException('Assumptions and title required');
 const b=await load(q);if(digest(b)!==q.baselineDigest)throw new ConflictException('Baseline changed; reload');
 let result;try{result=compare(b,q.assumptions);}catch{throw new BadRequestException('Invalid assumptions or allocation');}
 if(provenance)verifyOptimisation(b,q.assumptions,provenance);
 const inputDigest=inputHash(q.title.trim(),q.baselineDigest,q.assumptions,provenance);
 const existing=await tx.scenarioRun.findUnique({where:{authorId_requestId:{authorId:s.actor,requestId:q.requestId}}});
 if(existing){if(existing.inputDigest!==inputDigest||existing.organisationId!==s.organisationId||existing.rootId!==s.rootId||existing.periodId!==s.periodId||existing.domain!==s.domain||existing.purpose!==s.purpose)throw new ConflictException('Request identifier conflict');return {id:existing.id,state:existing.state,version:existing.version,synthetic:true};}
 const r=await tx.scenarioRun.create({data:{...scope(s),authorId:s.actor,requestId:q.requestId,title:q.title.trim(),mode:q.mode,metric:q.metric,dimensions:b.dimensions,publicationVersion:q.publicationVersion,baseline:b as unknown as Prisma.InputJsonValue,baselineDigest:q.baselineDigest,...(provenance?{optimisation:provenance as unknown as Prisma.InputJsonValue}:{}),assumptions:q.assumptions as unknown as Prisma.InputJsonValue,result:result as unknown as Prisma.InputJsonValue,resultDigest:digest(result),inputDigest}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.scenario.create',target:r.id,detail:{...audit(s),baselineDigest:r.baselineDigest,resultDigest:r.resultDigest}}});
 return {id:r.id,state:r.state,version:r.version,synthetic:true};
}
export async function scenarioDecide(tx:Prisma.TransactionClient,s:ScenarioScope,id:string,q:ScenarioDecision,load:Loader){
 const r=await find(tx,s,id);if(r.version!==q.expectedVersion)throw new ConflictException('Stale scenario version');if(!actions(s,r).includes(q.action))throw new ForbiddenException('Decision not authorised');
 if(q.rationale.trim().length<5)throw new BadRequestException('Rationale required');
 if(q.action!=='reject'){const v=await verified(r,load);if(q.action==='approve'&&!v.result.alternatives.some(a=>a.normal.feasible&&a.stress.feasible))throw new ConflictException('No alternative passes both constraint cases');}
 const state=q.action==='submit'?'SUBMITTED':q.action==='approve'?'APPROVED':'REJECTED',version=r.version+1;
 if((await tx.scenarioRun.updateMany({where:{id,state:r.state,version:r.version},data:{state,version}})).count!==1)throw new ConflictException('Concurrent decision');
 await tx.scenarioEvent.create({data:{runId:id,sequence:version,actorId:s.actor,assignmentId:s.assignmentId,action:q.action,rationale:q.rationale.trim()}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.scenario.'+q.action,target:id,detail:{...audit(s),version,resultDigest:r.resultDigest}}});
 return {id,state,version,synthetic:true};
}
