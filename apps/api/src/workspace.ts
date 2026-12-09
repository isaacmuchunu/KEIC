import {RegistryCreate,RegistryDecision,registryList,registryCreate,registryDetail,registryDecide,registryMonitor} from './workspace-model-registry';
import {PolicyInput,evaluatePolicy} from './workspace-policy';
import {readSeismograph} from './workspace-seismograph';
import {researchIntent,researchBrief,seismographBrief} from './domain/research-assistant';
import {profileFor} from './domain/advanced-profile';
import {readGenome,genomeDirectory} from './workspace-schoolgenome';
import {genomeDomains} from './domain/schoolgenome';
import {readInclusion} from './workspace-inclusion';
import {readPathway} from './workspace-pathway';
import {readAdvancedProfile} from './workspace-advanced';
import {retainSyntheticEvidence} from './domain/evidence-storage';
import {Controller,Get,Post,Body,Param,Query,Req,UseGuards,Injectable,ForbiddenException,NotFoundException,BadRequestException,ConflictException,ServiceUnavailableException,ParseUUIDPipe,Header} from '@nestjs/common';
import {ApiTags,ApiBearerAuth,IntersectionType} from '@nestjs/swagger';
import {Domain,Prisma,Tier} from '@prisma/client';
import {IsUUID,IsEnum,IsString,Length,IsOptional,IsInt,Min,Max,IsIn,IsISO8601} from 'class-validator';
import {Type} from 'class-transformer';
import {AuthGuard,ActorRequest} from './auth';
import {IngestionService,CsvBatch} from './ingestion';
import {PublicationService,CorrectionDto} from './publication';
import {AccessService} from './auth';
import {masterContract,previewSchoolMaster} from './workspace-school-master';
import {SpreadsheetBatch,parseSpreadsheet,resolveSpreadsheetRows} from './spreadsheet-intake';
import {parseBatchCsv} from './domain/csv';
import {dataRegister,batchDetail,scopedBatch,correctionOriginal,rowsAllowed,sourceFilter,sourceSubmitAllowed,type DataScope} from './workspace-data';
import {PrismaService} from './prisma.service';
import {GeographicIntelligenceService} from './geographic-intelligence';
import {IntelligenceService} from './intelligence';
import {metrics,metric} from './domain/analytics';
import {topology} from './domain/geographic';
import {riskNext,type RiskAction} from './domain/workflow';
import {RiskService,Draft,Revision,Decision} from './risk';
import {QaCreate,QaMutation,qaList,qaDetail,qaCreate,qaMutate,type QaScope} from './workspace-qa';
import {OptimisationInput,OptimisationSave,evaluateAllocation} from './workspace-optimisation';
import {ScenarioMode,ScenarioCreate,ScenarioDecision,scenarioList,scenarioDetail,scenarioCreate,scenarioDecide,type ScenarioScope} from './workspace-scenarios';
import {loadScenarioBaseline,digest,type BaselineQuery} from './workspace-scenario-baseline';
import {ModelCreate,ModelDecision,ModelMonitorRequest,modelMonitor,modelList,modelCreate,modelDetail,modelDecide,type ModelScope} from './workspace-model-governance';
import {ForecastOptions,forecastRead,type ForecastQuery} from './workspace-forecast';
import {enrolmentProfile} from './workspace-enrolment-profile';
import {reportDigest,type ReportPayload} from './domain/report-document';
import {ReportCreate,ReportMutation,ReportDownload,reportRegister,reportDetail,reportCreate,reportMutate,reportDownload,type ReportingScope} from './workspace-reporting';
import {exportCsv} from './domain/export';
import {administrationRead} from './workspace-administration';
import {canonical} from './domain/import-validation';
import {freshness} from './domain/cross-domain';
import {RiskPriorityService} from './risk-priority';
import {RiskCaseService} from './risk-cases';
import {InterventionGeographyService} from './intervention-geography';
import {InterventionExecutionService,Assign,TaskAction,Evidence,Versioned} from './intervention-execution';
import {InterventionOutcomeService,Verify,Correct} from './intervention-outcomes';
import {outcomeDetail} from './workspace-outcomes';
import {executionRead,executionAssignees} from './workspace-execution';
import {InterventionService,Create,Revise,Mutation,Decide} from './interventions';
import {interventionRegister,interventionDetail,scopedIntervention,requireDirect,verifiedCase,type InterventionScope} from './workspace-intervention';
class DataQuery{
 @IsUUID() rootId:string;
 @IsUUID() periodId:string;
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
}
class SectionQuery extends DataQuery{ @Type(()=>Number) @IsInt() @Min(1) @Max(2147483647) publicationVersion:number; }
class SeismographQuery extends SectionQuery{
 @IsString() @Length(1,80) assessmentCode:string;
 @IsString() @Length(1,80) instrumentVersion:string;
 @IsString() @Length(1,80) gradeCode:string;
 @IsString() @Length(1,80) learningAreaCode:string;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(100) threshold?:number;
 @IsOptional() @IsUUID() previousPeriodId?:string;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(2147483647) graphVersion?:number;
}
class PolicyRequest extends IntersectionType(SectionQuery,PolicyInput){}
class GenomeQuery extends SectionQuery{
 @IsOptional() @IsUUID() schoolId?:string;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(6) history?:number;
 @IsOptional() @IsString() @Length(0,100) search?:string;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(0) @Max(49) page?:number;
}
class InclusionQuery extends SectionQuery{
 @IsIn(['INCLUSION','INCLUSION_ACCESS','INCLUSION_DEVICE','INCLUSION_STAFF']) kind:string;
 @IsString() @Length(2,2000) dimensions:string;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(0) @Max(49) page?:number;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(0) @Max(2147483647) budgetUnits?:number;
}
class PathwayQuery extends SectionQuery{
 @IsIn(['G10','G11','G12']) gradeCode:'G10'|'G11'|'G12';
 @IsOptional() @IsString() @Length(1,80) combinationCode?:string;
 @IsOptional() @IsUUID() demandPeriodId?:string;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(0) @Max(49) page?:number;
}
class AdvancedProfileQuery extends SectionQuery{
 @IsString() @Length(1,80) profile:string;
 @IsOptional() @IsString() @Length(2,2000) dimensions?:string;
 @IsOptional() @IsUUID() previousPeriodId?:string;
}
class ResearchQuery extends AdvancedProfileQuery{
 @IsString() @Length(3,300) question:string;
}
class QaCreateQuery extends IntersectionType(DataQuery,QaCreate){}
class QaMutationQuery extends IntersectionType(DataQuery,QaMutation){}
class DataCsv extends IntersectionType(DataQuery,CsvBatch){}
class DataFile extends IntersectionType(DataQuery,SpreadsheetBatch){}
class DataCorrection extends IntersectionType(DataQuery,CorrectionDto){}
class DataAction extends DataQuery{ @IsIn(['validate','approve','reject','publish']) action:'validate'|'approve'|'reject'|'publish'; @IsOptional() @IsString() @Length(1,500) reason?:string; }
class RuleDraft extends IntersectionType(DataQuery,Draft){}
class RuleRevision extends IntersectionType(DataQuery,Revision){}
class RuleDecision extends IntersectionType(DataQuery,Decision){ @IsIn(['approve','retire']) action:'approve'|'retire'; }
class OutcomeVerify extends IntersectionType(SectionQuery,Verify){}
class OutcomeCorrect extends IntersectionType(SectionQuery,Correct){}
class ExecutionAssign extends IntersectionType(SectionQuery,Assign){}
class ExecutionTask extends IntersectionType(SectionQuery,TaskAction){}
class ExecutionEvidence extends IntersectionType(SectionQuery,Evidence){}
class ExecutionComplete extends IntersectionType(SectionQuery,Versioned){}
class InterventionCreate extends IntersectionType(SectionQuery,Create){}
class InterventionRevise extends IntersectionType(SectionQuery,Revise){}
class InterventionMutation extends IntersectionType(SectionQuery,Mutation){}
class InterventionDecide extends IntersectionType(SectionQuery,Decide){}
const caseActions=['acknowledge','review','verify','dismiss','resolve','close','reopen','assign','escalate'] as const;
type CaseAction=typeof caseActions[number];
class CaseMutation extends SectionQuery{
 @IsIn(caseActions) action:CaseAction;
 @IsInt() @Min(0) @Max(2147483646) expectedVersion:number;
 @IsString() @Length(5,500) rationale:string;
 @IsOptional() @IsUUID() ownerId?:string;
 @IsOptional() @IsISO8601({strict:true}) dueAt?:string;
 @IsOptional() @IsUUID() evidenceId?:string;
}
const casePermission=(action:CaseAction)=>action==='assign'||action==='escalate'?'risk:case:assign':['verify','dismiss','resolve','close','reopen'].includes(action)?'risk:case:verify':'risk:case:work';
class ReportQuery extends SectionQuery{
 @IsOptional() @IsIn(['FULL','NONE']) geometryMode?:'FULL'|'NONE';
 @IsString() @Length(1,80) metric:string;
 @IsOptional() @IsString() @Length(2,2000) dimensions?:string;
}
class OptimisationRequest extends IntersectionType(ReportQuery,OptimisationInput){}
class OptimisationSaveRequest extends IntersectionType(ReportQuery,OptimisationSave){}
class ScenarioBaselineRequest extends IntersectionType(ReportQuery,ScenarioMode){}
class ScenarioCreateRequest extends IntersectionType(ReportQuery,ScenarioCreate){}
class ScenarioDecisionRequest extends IntersectionType(DataQuery,ScenarioDecision){}
class RegistryCreateRequest extends IntersectionType(DataQuery,RegistryCreate){}
class RegistryDecisionRequest extends IntersectionType(DataQuery,RegistryDecision){}
class ModelCreateRequest extends IntersectionType(ReportQuery,ModelCreate){}
class ModelDecisionRequest extends IntersectionType(DataQuery,ModelDecision){}
class ModelMonitorQuery extends IntersectionType(DataQuery,ModelMonitorRequest){}
class ForecastRequest extends IntersectionType(ReportQuery,ForecastOptions){}
class SavedReportCreate extends IntersectionType(ReportQuery,ReportCreate){}
class SavedReportMutation extends IntersectionType(DataQuery,ReportMutation){}
class SavedReportDownload extends IntersectionType(DataQuery,ReportDownload){}
const include={organisation:true,role:{include:{permissions:{include:{permission:true}}}},jurisdiction:{select:{id:true,code:true,name:true,tier:true}},institution:{select:{id:true,code:true,name:true}},entitlements:true,receivedDelegations:true} satisfies Prisma.RoleAssignmentInclude;
type Assignment=Prisma.RoleAssignmentGetPayload<{include:typeof include}>;
const permissions=(a:Assignment)=>a.role.permissions.map(p=>p.permission.code);
const rootOf=(a:Assignment)=>a.jurisdiction? a.jurisdiction : a.institution?{...a.institution,tier:'INSTITUTION' as const}:null;
const can=(a:Assignment,domain:Domain,purpose:string,permission:string)=>permissions(a).includes(permission)&&a.entitlements.some(e=>e.domain===domain&&e.purpose===purpose&&e.sensitivity==='INTERNAL')&&(!['TSC','DEMO-TSC'].includes(a.organisation.code)||domain==='WORKFORCE');
const adminPermissions=['registry:read','academic:read','source:read','admin:registry','admin:assign','admin:source'];
const groupFor=(tier:Tier):Tier=>({NATIONAL:'COUNTY',REGION:'COUNTY',COUNTY:'SUBCOUNTY',SUBCOUNTY:'INSTITUTION',INSTITUTION:'INSTITUTION'} as const)[tier];
@Injectable()
export class WorkspaceService{
 constructor(private db:PrismaService,private geo:GeographicIntelligenceService,private intelligence:IntelligenceService,private priority:RiskPriorityService,private cases:RiskCaseService,private interventionGeo:InterventionGeographyService,private interventions:InterventionService,private risk:RiskService){}
 private async run<T>(actor:string,fn:(tx:Prisma.TransactionClient)=>Promise<T>){
  if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.KEIC_SYNTHETIC_PUBLICATION!=='true')throw new ForbiddenException('Synthetic workspace only');
  return this.db.$transaction(async tx=>{await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;return fn(tx);},{isolationLevel:'RepeatableRead',timeout:30000});
 }
 private async assignments(tx:Prisma.TransactionClient,actor:string,id?:string){
  const now=new Date();
  const rows=await tx.roleAssignment.findMany({where:{id,principalId:actor,principal:{active:true},revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},include,orderBy:{id:'asc'},take:101});
  if(rows.length>100)throw new ServiceUnavailableException('Assignment limit');
  return rows.filter(a=>a.authorityScheme==='DEMO'&&a.organisation.code.startsWith('DEMO-')&&a.role.organisationId===a.organisationId&&!a.receivedDelegations.length&&Boolean(a.jurisdiction)!==Boolean(a.institution)&&rootOf(a)?.code.startsWith('DEMO-'));
 }
 async bootstrap(actor:string){return this.run(actor,async tx=>{
  const assignments=await this.assignments(tx,actor);
  const contexts=assignments.flatMap(a=>{
   const root=rootOf(a)!;
   const read=a.institution?'indicator:read':'indicator:geographic:read';
   const grants=a.entitlements.filter(e=>e.sensitivity==='INTERNAL'&&[read,'import:read',...(process.env.KEIC_SYNTHETIC_QA==='true'&&a.organisation.code==='DEMO-MOE'?['qa:read']:[]),...(a.institution?['risk:rule:read','risk:case:read','intervention:read']:[]),...(process.env.KEIC_SYNTHETIC_REPORTS==='true'?['report:read']:[]),...(process.env.KEIC_SYNTHETIC_FORECAST==='true'?['forecast:read']:[]),...(process.env.KEIC_SYNTHETIC_SCENARIOS==='true'?['scenario:read']:[]),...adminPermissions].some(p=>can(a,e.domain,e.purpose,p))).map(e=>({domain:e.domain,purpose:e.purpose,permissions:permissions(a).filter(p=>!['report:read','report:draft','report:approve','report:publish'].includes(p)||process.env.KEIC_SYNTHETIC_REPORTS==='true').filter(p=>!p.startsWith('scenario:')||process.env.KEIC_SYNTHETIC_SCENARIOS==='true').filter(p=>!p.startsWith('model:')||process.env.KEIC_SYNTHETIC_FORECAST==='true').filter(p=>!p.startsWith('forecast:')||process.env.KEIC_SYNTHETIC_FORECAST==='true').filter(p=>!p.startsWith('qa:')||process.env.KEIC_SYNTHETIC_QA==='true'&&a.organisation.code==='DEMO-MOE')}));
   return grants.length?[{id:a.id,role:a.role.code,roleName:a.role.name,organisation:a.organisation.code,organisationName:a.organisation.name,root,grants,validUntil:a.validUntil}]:[];
  });
  const periods=contexts.length?await tx.academicPeriod.findMany({where:{code:{startsWith:'DEMO-'},startsAt:{lte:new Date()}},select:{id:true,code:true,year:true,term:true,startsAt:true,endsAt:true},orderBy:[{startsAt:'desc'},{id:'asc'}],take:100}):[];
  const publications=contexts.length?await tx.dataPublication.findMany({where:{synthetic:true},select:{version:true,createdAt:true},orderBy:{version:'desc'},take:50}):[];
  const allowed=new Set(contexts.flatMap(c=>c.grants.map(g=>g.domain)));
  await tx.auditEvent.create({data:{actor,action:'workspace.contexts.read',target:actor,detail:{count:contexts.length}}});
  return {actorId:actor,contexts,periods,publications,metrics:metrics.filter(m=>allowed.has(m.domain)),synthetic:true};
 });}
 private async sectionScope(tx:Prisma.TransactionClient,a:Assignment,q:DataQuery){
  const period=await tx.academicPeriod.findUnique({where:{id:q.periodId}}),now=new Date();
  if(!period?.code.startsWith('DEMO-')||period.startsAt>now)throw new NotFoundException();
  if(a.institution){if(q.rootId!==a.institution.id)throw new NotFoundException();return {root:rootOf(a)!,schools:[a.institution.id]};}
  const root=await tx.jurisdiction.findUnique({where:{id:q.rootId}});
  if(!root?.code.startsWith('DEMO-')||root.tier==='INSTITUTION')throw new NotFoundException();
  const links=await tx.jurisdictionRelationship.findMany({where:{authorityScheme:a.authorityScheme,OR:[{validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},{validFrom:{lt:period.endsAt},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]}]},take:20001});
  if(links.length>20000)throw new ServiceUnavailableException('Topology limit');
  const current=topology(links.filter(l=>l.validFrom<=now&&(!l.validUntil||l.validUntil>now)));
  const stable=links.filter(l=>l.validFrom<=period.startsAt&&(!l.validUntil||l.validUntil>=period.endsAt));
  const historical=topology(stable);
  const same=(id:string)=>{let p:string|undefined=id;while(p){if(current.parents.get(p)!==historical.parents.get(p))return false;p=current.parents.get(p);}return true;};
  if(!same(a.jurisdictionId!)||!same(root.id)||!current.descendants(a.jurisdictionId!).has(root.id)||!historical.descendants(a.jurisdictionId!).has(root.id))throw new NotFoundException();
  const ids=current.descendants(root.id);
  if(historical.descendants(root.id).size!==ids.size||[...ids].some(id=>!same(id))||links.some(l=>l.validFrom<period.endsAt&&(!l.validUntil||l.validUntil>period.startsAt)&&(ids.has(l.parentId)||ids.has(l.childId))&&!stable.some(s=>s.id===l.id)))throw new ServiceUnavailableException('Changing geography');
  const members=await tx.institutionJurisdictionMembership.findMany({where:{authorityScheme:a.authorityScheme,jurisdictionId:{in:[...ids]},OR:[{validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},{validFrom:{lt:period.endsAt},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]}]},take:20001});
  if(members.length>20000)throw new ServiceUnavailableException('Membership limit');
  const cm=members.filter(m=>m.validFrom<=now&&(!m.validUntil||m.validUntil>now)),hm=members.filter(m=>m.validFrom<period.endsAt&&(!m.validUntil||m.validUntil>period.startsAt));
  if(cm.length!==hm.length||hm.some(m=>m.validFrom>period.startsAt||m.validUntil&&m.validUntil<period.endsAt||!cm.some(c=>c.id===m.id)))throw new ServiceUnavailableException('Changing membership');
  const schools=[...new Set(cm.map(m=>m.institutionId))];
  if(schools.length!==cm.length||schools.length>5000||await tx.institution.count({where:{id:{in:schools},code:{startsWith:'DEMO-'}}})!==schools.length)throw new ServiceUnavailableException('Institution scope limit');
  return {root,schools};
 }
 private async scopedRiskCase(tx:Prisma.TransactionClient,actor:string,assignmentId:string,id:string,q:SectionQuery){
  if(process.env.KEIC_SYNTHETIC_RISK!=='true')throw new ForbiddenException('Synthetic risk only');
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read')||!can(a,q.domain,q.purpose,a.institution?'risk:case:read':'risk:case:geographic:read'))throw new NotFoundException();
  const {schools}=await this.sectionScope(tx,a,q);
  const row=await tx.riskCase.findUnique({where:{id},select:{institutionId:true,periodId:true}});
  if(!row?.institutionId||row.periodId!==q.periodId||!schools.includes(row.institutionId))throw new NotFoundException();
  const scope={institutionId:row.institutionId,domain:q.domain,purpose:q.purpose};
  const c=await this.cases.find(tx,id,scope);
  return {a,c,scope};
 }
 async caseDetail(actor:string,assignmentId:string,id:string,q:SectionQuery){return this.run(actor,async tx=>{
  const {a,c,scope}=await this.scopedRiskCase(tx,actor,assignmentId,id,q);
  const school=await tx.institution.findUniqueOrThrow({where:{id:scope.institutionId},select:{id:true,name:true,code:true}});
  const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
  const evidence=await tx.riskEvaluation.findMany({where:{ruleVersion:{ruleId:c.ruleId},indicator:{institutionId:scope.institutionId,periodId:c.periodId!,purpose:q.purpose,dimensionKey:c.dimensionKey,publication:{synthetic:true}},OR:[{caseId:id,result:'BREACH'},{result:'CLEAR',indicator:{publicationId:latest?.id??'UNAVAILABLE'},ruleVersion:{state:'APPROVED'}}]},select:{id:true,result:true,observedValue:true,coverage:true,explanation:true,evaluatedAt:true,ruleVersion:{select:{version:true,operator:true,threshold:true}},indicator:{select:{suppressed:true,publication:{select:{version:true}}}}},orderBy:[{evaluatedAt:'desc'},{id:'asc'}],take:101});
  const history=await tx.riskCaseTransition.findMany({where:{caseId:id},select:{sequence:true,fromState:true,toState:true,action:true,rationale:true,occurredAt:true},orderBy:{sequence:'desc'},take:101});
  const direct=Boolean(a.institution),active=!['CLOSED','DISMISSED','RESOLVED'].includes(c.state),now=new Date();
  const actions=direct?caseActions.filter(action=>{
   if(!can(a,q.domain,q.purpose,casePermission(action)))return false;
   if(action==='assign')return active;
   if(action==='escalate')return active&&!!c.ownerId&&!!c.reviewDueAt&&c.reviewDueAt<=now&&c.escalationLevel<3;
   try{riskNext(c.state,action as RiskAction);}catch{return false;}
   return action==='acknowledge'||action==='review'?c.ownerId===actor:!!c.ownerId&&c.ownerId!==actor;
  }):[];
  const candidates=actions.some(x=>x==='assign'||x==='escalate')?await tx.roleAssignment.findMany({where:{organisationId:a.organisationId,institutionId:scope.institutionId,jurisdictionId:null,authorityScheme:'DEMO',principal:{active:true},revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],role:{permissions:{some:{permission:{code:'risk:case:work'}}}},entitlements:{some:{domain:q.domain,purpose:q.purpose,sensitivity:'INTERNAL'}}},include,orderBy:{id:'asc'},take:101}):[];
  if(candidates.length>100)throw new ServiceUnavailableException('Assignee limit');
  const assignees=[...new Map(candidates.filter(x=>x.role.organisationId===x.organisationId&&!x.receivedDelegations.length&&can(x,q.domain,q.purpose,'risk:case:work')).map(x=>[x.principalId,{id:x.principalId,label:x.role.name+' · '+x.principalId.slice(0,8)}])).values()];
  await tx.auditEvent.create({data:{actor,action:'workspace.case.read',target:id,detail:{assignmentId,domain:q.domain,purpose:q.purpose,rootId:q.rootId}}});
  return {case:{id:c.id,institution:school,rule:c.rule.name,state:c.state,severity:c.severity,version:c.version,openedAt:c.openedAt,reviewDueAt:c.reviewDueAt,assigned:!!c.ownerId,escalationLevel:c.escalationLevel},evidence:evidence.slice(0,100),history:history.slice(0,100),truncated:evidence.length>100||history.length>100,actions,assignees,readOnly:!direct,synthetic:true};
 });}
 async caseAction(actor:string,assignmentId:string,id:string,q:CaseMutation){return this.risk.run(actor,async tx=>{
  const {a,c,scope}=await this.scopedRiskCase(tx,actor,assignmentId,id,q);
  if(!a.institution||!can(a,q.domain,q.purpose,casePermission(q.action)))throw new NotFoundException();
  if(q.ownerId&&(q.action==='assign'||q.action==='escalate')){
   const now=new Date();
   const target=await tx.roleAssignment.findMany({where:{principalId:q.ownerId,principal:{active:true},organisationId:a.organisationId,institutionId:scope.institutionId,jurisdictionId:null,authorityScheme:'DEMO',revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},include});
   if(!target.some(x=>x.role.organisationId===x.organisationId&&!x.receivedDelegations.length&&can(x,q.domain,q.purpose,'risk:case:work')))throw new NotFoundException();
  }
  return this.cases.mutate(actor,c.id,{...scope,action:q.action,expectedVersion:q.expectedVersion,rationale:q.rationale,ownerId:q.ownerId,dueAt:q.dueAt,evidenceId:q.evidenceId},tx);
 });}
 private async interventionScope(tx:Prisma.TransactionClient,actor:string,assignmentId:string,q:SectionQuery):Promise<InterventionScope>{
  if(process.env.KEIC_SYNTHETIC_RISK!=='true')throw new ForbiddenException('Synthetic risk only');
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read')||!can(a,q.domain,q.purpose,a.institution?'intervention:read':'intervention:geographic:read'))throw new NotFoundException();
  const {schools}=await this.sectionScope(tx,a,q);
  return {actor,assignmentId,schools,periodId:q.periodId,domain:q.domain,purpose:q.purpose,directInstitutionId:a.institutionId,can:permission=>can(a,q.domain,q.purpose,permission)};
 }
 private async dataScope(tx:Prisma.TransactionClient,actor:string,assignmentId:string,q:DataQuery):Promise<DataScope>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,'import:read'))throw new NotFoundException();
  const {schools}=await this.sectionScope(tx,a,q);
  return {actor,assignmentId,organisationCode:a.organisation.code,direct:!!a.institution,schools,periodId:q.periodId,domain:q.domain,purpose:q.purpose,can:p=>can(a,q.domain,q.purpose,p)};
 }
 private async dataWrite<T>(actor:string,fn:(tx:Prisma.TransactionClient)=>Promise<T>){
  if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.KEIC_SYNTHETIC_PUBLICATION!=='true')throw new ForbiddenException('Synthetic data only');
  try{return await this.db.$transaction(async tx=>{await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;return fn(tx);},{isolationLevel:'Serializable',timeout:60000});}catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&['P2002','P2034'].includes(e.code))throw new BadRequestException('Concurrent data change; reload');throw e;}
 }
 private async directRiskScope(tx:Prisma.TransactionClient,actor:string,assignmentId:string,q:DataQuery,permission:string){
  if(process.env.KEIC_SYNTHETIC_RISK!=='true')throw new ForbiddenException('Synthetic risk only');
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a?.institution||a.institution.id!==q.rootId||!can(a,q.domain,q.purpose,permission))throw new NotFoundException();
  await this.sectionScope(tx,a,q);return {a,scope:{institutionId:q.rootId,domain:q.domain,purpose:q.purpose}};
 }
 private async qaScope(tx:Prisma.TransactionClient,actor:string,assignmentId:string,q:DataQuery):Promise<QaScope>{
  if(process.env.KEIC_SYNTHETIC_QA!=='true')throw new ForbiddenException('Synthetic QA disabled');
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||a.organisation.code!=='DEMO-MOE'||!can(a,q.domain,q.purpose,'qa:read'))throw new NotFoundException();
  const {schools}=await this.sectionScope(tx,a,q);
  return {actor,assignmentId,organisationId:a.organisationId,schools,periodId:q.periodId,domain:q.domain,purpose:q.purpose,direct:!!a.institution,can:p=>can(a,q.domain,q.purpose,p)};
 }
 async qaList(actor:string,assignmentId:string,q:DataQuery){return this.run(actor,async tx=>qaList(tx,await this.qaScope(tx,actor,assignmentId,q)));}
 async qaDetail(actor:string,assignmentId:string,id:string,q:DataQuery){return this.run(actor,async tx=>qaDetail(tx,await this.qaScope(tx,actor,assignmentId,q),id));}
 async qaCreate(actor:string,assignmentId:string,q:QaCreateQuery){return this.dataWrite(actor,async tx=>qaCreate(tx,await this.qaScope(tx,actor,assignmentId,q),q));}
 async qaMutate(actor:string,assignmentId:string,id:string,q:QaMutationQuery){return this.dataWrite(actor,async tx=>qaMutate(tx,await this.qaScope(tx,actor,assignmentId,q),id,q));}
 async seismograph(actor:string,assignmentId:string,q:SeismographQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||q.domain!=='LEARNING'||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read'))throw new NotFoundException();
  const scope=await this.sectionScope(tx,a,q),prior=q.previousPeriodId?await this.sectionScope(tx,a,{...q,periodId:q.previousPeriodId}):null;
  const result=await readSeismograph(tx,q,scope.schools,prior?.schools);
  await tx.auditEvent.create({data:{actor,action:'workspace.seismograph.read',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose,periodId:q.periodId,publicationVersion:q.publicationVersion,lineageDigest:result.lineageDigest}}});return result;
 });}
 async research(actor:string,assignmentId:string,q:ResearchQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read')||(q.profile==='SEISMOGRAPH'?q.domain!=='LEARNING':profileFor(q.profile)?.domain!==q.domain))throw new NotFoundException();
  const scope=await this.sectionScope(tx,a,q),pub=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}});
  if(!pub?.synthetic)throw new NotFoundException();
  const base={rootId:q.rootId,periodId:q.periodId,publicationVersion:q.publicationVersion,domain:q.domain,profile:q.profile,synthetic:true,engine:'DETERMINISTIC_GROUNDED_V1'};
  const intent=researchIntent(q.question);
  if(!intent){await tx.auditEvent.create({data:{actor,action:'workspace.research.abstained',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose,periodId:q.periodId}}});return {...base,status:'UNSUPPORTED_QUESTION',intent:null,claims:[],evidence:[],limitations:['Use a supported question and explicit cohort. No free-form or external model execution.'],answerDigest:null};}
  const prior=q.previousPeriodId?await this.sectionScope(tx,a,{...q,periodId:q.previousPeriodId}):null;
  let result;
  if(q.profile==='SEISMOGRAPH'){
   let f:Record<string,unknown>;try{f=JSON.parse(q.dimensions??'{}');if(!f||typeof f!=='object'||Array.isArray(f)||Object.keys(f).sort().join(',')!=='assessmentCode,gradeCode,instrumentVersion,learningAreaCode'||Object.values(f).some(v=>typeof v!=='string'))throw Error();}catch{throw new BadRequestException('Select exact assessment cohort');}
   const gaps=await readSeismograph(tx,{...q,assessmentCode:f.assessmentCode as string,instrumentVersion:f.instrumentVersion as string,gradeCode:f.gradeCode as string,learningAreaCode:f.learningAreaCode as string},scope.schools,prior?.schools);
   result=seismographBrief(intent,gaps);
  }else result=researchBrief(intent,await readAdvancedProfile(tx,q,scope.schools,prior?.schools));
  await tx.auditEvent.create({data:{actor,action:'workspace.research.read',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose,periodId:q.periodId,publicationVersion:q.publicationVersion,intent,answerDigest:result.answerDigest}}});return {...base,...result};
 });}
 async genome(actor:string,assignmentId:string,q:GenomeQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0],permission=a?.institution?'indicator:read':'indicator:geographic:read';
  if(!a||!can(a,q.domain,q.purpose,permission))throw new NotFoundException();
  const scope=await this.sectionScope(tx,a,q);
  const publication=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}});
  if(!publication?.synthetic)throw new NotFoundException();
  if(!q.schoolId){const result=await genomeDirectory(tx,q,scope.schools);await tx.auditEvent.create({data:{actor,action:'workspace.genome.directory',target:q.rootId,detail:{assignmentId,periodId:q.periodId,domain:q.domain,purpose:q.purpose}}});return result;}
  if(!scope.schools.includes(q.schoolId))throw new NotFoundException();
  const current=await tx.academicPeriod.findUniqueOrThrow({where:{id:q.periodId}});
  const prior=await tx.academicPeriod.findMany({where:{code:{startsWith:'DEMO-'},curriculumId:current.curriculumId,endsAt:{lte:current.startsAt}},orderBy:[{startsAt:'desc'},{id:'asc'}],take:(q.history??4)-1});
  for(const p of prior){const old=await this.sectionScope(tx,a,{...q,periodId:p.id});if(!old.schools.includes(q.schoolId))throw new NotFoundException();}
  const domains=genomeDomains.filter(d=>can(a,d,q.purpose,permission));
  const riskEnabled=process.env.KEIC_SYNTHETIC_RISK==='true';
  const result=await readGenome(tx,q,[current,...prior],{domains,riskDomains:riskEnabled?domains.filter(d=>can(a,d,q.purpose,a.institution?'risk:case:read':'risk:case:geographic:read')):[],interventionDomains:riskEnabled?domains.filter(d=>can(a,d,q.purpose,a.institution?'intervention:read':'intervention:geographic:read')):[]},this.cases,this.interventions);
  await tx.auditEvent.create({data:{actor,action:'workspace.genome.read',target:q.schoolId,detail:{assignmentId,rootId:q.rootId,domain:q.domain,purpose:q.purpose,periodId:q.periodId,publicationVersion:q.publicationVersion,domains,lineageDigest:result.lineageDigest}}});
  return result;
 });}
 async inclusion(actor:string,assignmentId:string,q:InclusionQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0],permission=a?.institution?'indicator:read':'indicator:geographic:read';
  if(!a||!can(a,q.domain,q.purpose,permission))throw new NotFoundException();
  const scope=await this.sectionScope(tx,a,q);
  const allowSchoolResources=!!a.institution||can(a,q.domain,q.purpose,'scenario:institution:read');
  if(q.budgetUnits!==undefined&&(!allowSchoolResources||!can(a,q.domain,q.purpose,'scenario:optimise')))throw new NotFoundException();
  const result=await readInclusion(tx,q,scope.schools,allowSchoolResources);
  await tx.auditEvent.create({data:{actor,action:'workspace.inclusion.read',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose,periodId:q.periodId,publicationVersion:q.publicationVersion,kind:q.kind,lineageDigest:result.lineageDigest}}});
  return result;
 });}
 async pathway(actor:string,assignmentId:string,q:PathwayQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0],permission=a?.institution?'indicator:read':'indicator:geographic:read';
  if(!a||q.domain!=='LEARNERS'||!can(a,q.domain,q.purpose,permission))throw new NotFoundException();
  const scope=await this.sectionScope(tx,a,q),demand=q.demandPeriodId?await this.sectionScope(tx,a,{...q,periodId:q.demandPeriodId}):scope;
  const includeResources=can(a,'WORKFORCE',q.purpose,permission)&&can(a,'INFRASTRUCTURE',q.purpose,permission);
  const result=await readPathway(tx,q,scope.schools,demand.schools,includeResources);
  await tx.auditEvent.create({data:{actor,action:'workspace.pathway.read',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose,periodId:q.periodId,publicationVersion:q.publicationVersion,combinationCode:q.combinationCode??null,lineageDigest:result.analysis?.lineageDigest??null}}});
  return result;
 });}
 async advancedProfile(actor:string,assignmentId:string,q:AdvancedProfileQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read'))throw new NotFoundException();
  const scope=await this.sectionScope(tx,a,q);
  const previous=q.previousPeriodId?await this.sectionScope(tx,a,{...q,periodId:q.previousPeriodId}):null;
  const result=await readAdvancedProfile(tx,q,scope.schools,previous?.schools);
  await tx.auditEvent.create({data:{actor,action:'workspace.advanced.read',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose,periodId:q.periodId,publicationVersion:q.publicationVersion,profile:q.profile,lineageDigest:result.lineageDigest}}});
  return result;
 });}
 async institutionIdentity(actor:string,assignmentId:string,schoolId:string,q:DataQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||rootOf(a)?.id!==q.rootId||!can(a,q.domain,q.purpose,'registry:read'))throw new NotFoundException();
  const {schools}=await this.sectionScope(tx,a,q);
  if(!schools.includes(schoolId))throw new NotFoundException();
  const period=await tx.academicPeriod.findUniqueOrThrow({where:{id:q.periodId}});
  const school=await tx.institution.findFirst({where:{id:schoolId,code:{startsWith:'DEMO-'}},select:{id:true,name:true,code:true,offeredLevels:{where:{validFrom:{lte:period.startsAt},OR:[{validUntil:null},{validUntil:{gte:period.endsAt}}]},select:{level:true},orderBy:{level:'asc'}}}});
  if(!school)throw new NotFoundException();
  await tx.auditEvent.create({data:{actor,action:'workspace.institution.identity',target:schoolId,detail:{assignmentId,rootId:q.rootId,domain:q.domain,purpose:q.purpose,periodId:q.periodId}}});
  return {school:{id:school.id,name:school.name,code:school.code,levels:[...new Set(school.offeredLevels.map(l=>l.level))]},synthetic:true};
 });}
 async administration(actor:string,assignmentId:string,q:DataQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||rootOf(a)?.id!==q.rootId||!adminPermissions.some(p=>can(a,q.domain,q.purpose,p)))throw new NotFoundException();
  return administrationRead(tx,{actor,assignmentId,organisationId:a.organisationId,authorityScheme:a.authorityScheme,rootId:q.rootId,institutionId:a.institutionId,domain:q.domain,purpose:q.purpose,can:p=>can(a,q.domain,q.purpose,p),permissionIds:a.role.permissions.map(p=>p.permissionId)},new AccessService(this.db));
 });}
 async activity(actor:string,assignmentId:string,q:DataQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];if(!a||rootOf(a)?.id!==q.rootId||!a.entitlements.some(e=>e.domain===q.domain&&e.purpose===q.purpose&&e.sensitivity==='INTERNAL')||(['TSC','DEMO-TSC'].includes(a.organisation.code)&&q.domain!=='WORKFORCE'))throw new NotFoundException();
  // Only events explicitly bound to this selected assignment; omit payloads, actor identifiers and other users.
  const rows=await tx.auditEvent.findMany({where:{actor,AND:[{detail:{path:['assignmentId'],equals:assignmentId}},{detail:{path:['domain'],equals:q.domain}},{detail:{path:['purpose'],equals:q.purpose}}],action:{startsWith:'workspace.'}},select:{id:true,action:true,createdAt:true},orderBy:[{createdAt:'desc'},{id:'asc'}],take:101});
  return {items:rows.slice(0,100),truncated:rows.length>100,synthetic:true,scope:'PERSONAL_ASSIGNMENT_ACTIVITY_ONLY'};
 });}
 async rules(actor:string,assignmentId:string,q:DataQuery){return this.run(actor,async tx=>{
  const {a}=await this.directRiskScope(tx,actor,assignmentId,q,'risk:rule:read');
  const draft=can(a,q.domain,q.purpose,'risk:rule:draft'),approve=can(a,q.domain,q.purpose,'risk:rule:approve');
  const rows=await tx.riskRule.findMany({where:{domain:q.domain,purpose:q.purpose,scopeKey:'INSTITUTION:'+q.rootId,code:{startsWith:'DEMO-RISK-'}},include:{versions:{include:{definition:{select:{code:true,unit:true}}},orderBy:{version:'desc'},take:21}},orderBy:{id:'asc'},take:101});
  const defs=await tx.indicatorDefinition.findMany({where:{domain:q.domain,state:'DRAFT',code:{not:'reported_enrolment'}},take:101});
  const definitions=defs.filter(d=>{const m=metric(d.code);return !!m&&m.version===d.version&&canonical(m)===canonical(d.formula)}).map(d=>({id:d.id,code:d.code,unit:d.unit,dimensions:d.allowedDimensions}));
  await tx.auditEvent.create({data:{actor,action:'workspace.rules.read',target:q.rootId,detail:{assignmentId}}});
  return {canDraft:draft,definitions,items:rows.slice(0,100).map(r=>({id:r.id,name:r.name,versions:r.versions.slice(0,20).map((v,index)=>({id:v.id,version:v.version,state:v.state,definition:v.definition,dimensionKey:v.dimensionKey,threshold:v.threshold,operator:v.operator,minimumCoverage:v.minimumCoverage,maxAgeHours:v.maxAgeHours,severity:v.severity,approvalRationale:v.approvalRationale,actions:[...(draft&&index===0&&v.state!=='DRAFT'?['revise']:[]),...(approve&&v.createdBy!==actor&&v.createdBy!=='UNRESOLVED'&&v.state==='DRAFT'?['approve']:[]),...(approve&&v.createdBy!==actor&&v.state==='APPROVED'?['retire']:[])]}))})),truncated:rows.length>100||rows.some(r=>r.versions.length>20)||defs.length>100,synthetic:true};
 });}
 async ruleDraft(actor:string,assignmentId:string,q:RuleDraft){return this.risk.run(actor,async tx=>{
  const {a,scope}=await this.directRiskScope(tx,actor,assignmentId,q,'risk:rule:read');if(!can(a,q.domain,q.purpose,'risk:rule:draft')||q.institutionId!==scope.institutionId)throw new NotFoundException();return this.risk.draft(actor,q,tx);
 });}
 async ruleRevise(actor:string,assignmentId:string,id:string,q:RuleRevision){return this.risk.run(actor,async tx=>{
  const {a,scope}=await this.directRiskScope(tx,actor,assignmentId,q,'risk:rule:read');if(!can(a,q.domain,q.purpose,'risk:rule:draft')||q.institutionId!==scope.institutionId)throw new NotFoundException();return this.risk.revise(actor,id,q,tx);
 });}
 async ruleDecision(actor:string,assignmentId:string,id:string,q:RuleDecision){return this.risk.run(actor,async tx=>{
  const {a,scope}=await this.directRiskScope(tx,actor,assignmentId,q,'risk:rule:read');if(!can(a,q.domain,q.purpose,'risk:rule:approve')||q.institutionId!==scope.institutionId)throw new NotFoundException();return q.action==='approve'?this.risk.approve(actor,id,q,tx):this.risk.retire(actor,id,q,tx);
 });}
 async inbox(actor:string,assignmentId:string,q:DataQuery){return this.run(actor,async tx=>{
  const {scope}=await this.directRiskScope(tx,actor,assignmentId,q,'risk:case:read');
  const result=await this.cases.notifications(actor,scope,tx);
  // Inbox spans case periods for this institution; no notification content from another assignment.
  return result;
 });}
 async inboxRead(actor:string,assignmentId:string,id:string,q:DataQuery){return this.risk.run(actor,async tx=>{
  const {scope}=await this.directRiskScope(tx,actor,assignmentId,q,'risk:case:read');return this.cases.markRead(actor,id,scope,tx);
 });}
 async dataRegister(actor:string,assignmentId:string,q:DataQuery){return this.run(actor,async tx=>{
  const s=await this.dataScope(tx,actor,assignmentId,q),result=await dataRegister(tx,s);
  await tx.auditEvent.create({data:{actor,action:'workspace.data.list',target:q.rootId,detail:{assignmentId,count:result.items.length}}});return result;
 });}
 async dataDetail(actor:string,assignmentId:string,id:string,q:DataQuery){return this.run(actor,async tx=>{
  const s=await this.dataScope(tx,actor,assignmentId,q),result=await batchDetail(tx,s,id);
  await tx.auditEvent.create({data:{actor,action:'workspace.data.read',target:id,detail:{assignmentId}}});return result;
 });}
 async dataCreate(actor:string,assignmentId:string,q:DataCsv){return this.dataWrite(actor,async tx=>{
  const s=await this.dataScope(tx,actor,assignmentId,q),source=await tx.dataSource.findFirst({where:{id:q.sourceId,enabled:true,...sourceFilter(s)}});if(!source||!sourceSubmitAllowed(s,source)||source.identifierScheme)throw new NotFoundException();
  let rows;try{rows=parseBatchCsv(q.csv);}catch{throw new BadRequestException('Invalid CSV envelope');}if(!rowsAllowed(s,rows))throw new NotFoundException();
  return new IngestionService(this.db,new AccessService(this.db)).create(actor,{sourceId:q.sourceId,contractId:q.contractId,domain:q.domain,purpose:q.purpose,idempotencyKey:q.idempotencyKey,rows},tx,undefined,assignmentId);
 });}
 async dataFile(actor:string,assignmentId:string,q:DataFile){
  if(q.template==='SCHOOL_MASTER')throw new BadRequestException('Use school master preview');
  // Check authority before sending bytes to the private parser, then recheck in the write transaction.
  const authorize=async(tx:Prisma.TransactionClient)=>{const s=await this.dataScope(tx,actor,assignmentId,q),source=await tx.dataSource.findFirst({where:{id:q.sourceId,enabled:true,...sourceFilter(s)}});if(!source||!sourceSubmitAllowed(s,source))throw new NotFoundException();const now=new Date(),contract=await tx.sourceContract.findFirst({where:{id:q.contractId,sourceId:source.id,approvedBy:{not:null},validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]}});if(!contract)throw new NotFoundException();return {s,source};};
  await this.run(actor,authorize);
  const parsed=await parseSpreadsheet(q);
  return this.dataWrite(actor,async tx=>{
   const {s,source}=await authorize(tx),rows=await resolveSpreadsheetRows(tx,s,parsed,source.identifierScheme);
   if(!rowsAllowed(s,rows))throw new NotFoundException();
   await retainSyntheticEvidence(q.contentBase64,parsed.provenance.sha256);
   return new IngestionService(this.db,new AccessService(this.db)).create(actor,{sourceId:q.sourceId,contractId:q.contractId,domain:q.domain,purpose:q.purpose,idempotencyKey:q.idempotencyKey,rows},tx,parsed.provenance,assignmentId);
  });
 }
 async schoolMasterPreview(actor:string,assignmentId:string,q:DataFile){
  if(q.template!=='SCHOOL_MASTER'||q.domain!=='LEARNERS')throw new BadRequestException('School master template requires LEARNERS');
  const authorize=async(tx:Prisma.TransactionClient)=>{
   const s=await this.dataScope(tx,actor,assignmentId,q),a=(await this.assignments(tx,actor,assignmentId))[0];
   if(!a?.jurisdictionId||s.direct||s.organisationCode!=='DEMO-MOE'||!s.can('admin:registry')||!s.can('registry:read'))throw new NotFoundException();
   const source=await tx.dataSource.findFirst({where:{...sourceFilter(s),id:q.sourceId,code:'DEMO-KEMIS',enabled:true,identifierScheme:'KEMIS'}});
   // sourceFilter is constrained further by exact source code.
   if(!source||source.code!=='DEMO-KEMIS'||!sourceSubmitAllowed(s,source))throw new NotFoundException();
   const now=new Date(),contract=await tx.sourceContract.findFirst({where:{id:q.contractId,sourceId:source.id,approvedBy:{not:null},validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]}});
   if(!contract||!masterContract(contract.schema))throw new NotFoundException();
   const jurisdictions=await new AccessService(this.db).descendants(q.rootId,a.authorityScheme,now,tx);
   if(jurisdictions.length>5000)throw new ServiceUnavailableException('Jurisdiction limit');
   return {schools:s.schools,jurisdictions,periodId:q.periodId,actor,assignmentId,rootId:q.rootId,purpose:q.purpose};
  };
  await this.run(actor,authorize);const parsed=await parseSpreadsheet(q);
  return this.dataWrite(actor,async tx=>previewSchoolMaster(tx,await authorize(tx),parsed));
 }
 async dataAction(actor:string,assignmentId:string,id:string,q:DataAction){return this.dataWrite(actor,async tx=>{
  const s=await this.dataScope(tx,actor,assignmentId,q),b=await scopedBatch(tx,s,id);
  if(!s.can(q.action==='validate'?'import:validate':q.action==='publish'?'import:publish':'import:approve'))throw new NotFoundException();
  if(b.replacementCorrection&&['approve','publish'].includes(q.action))await correctionOriginal(tx,s,b.replacementCorrection,'correction:review');
  const scope={domain:q.domain,purpose:q.purpose},access=new AccessService(this.db),pub=new PublicationService(this.db,access);
  if(q.action==='validate')return new IngestionService(this.db,access).validate(actor,scope,id,tx);
  if(q.action==='approve')return pub.approve(actor,id,scope,tx);
  if(q.action==='publish')return pub.publish(actor,id,scope,tx);
  if(!q.reason?.trim())throw new BadRequestException('Rejection reason required');
  return pub.reject(actor,id,{...scope,reason:q.reason},tx);
 });}
 async dataCorrection(actor:string,assignmentId:string,q:DataCorrection){return this.dataWrite(actor,async tx=>{
  const s=await this.dataScope(tx,actor,assignmentId,q);await scopedBatch(tx,s,q.replacementBatchId);await correctionOriginal(tx,s,{factId:q.factId??null,issueId:q.issueId??null},'correction:request');
  return new PublicationService(this.db,new AccessService(this.db)).request(actor,q,tx);
 });}
 async outcomeDetail(actor:string,assignmentId:string,id:string,q:SectionQuery){return this.run(actor,async tx=>{
  const s=await this.interventionScope(tx,actor,assignmentId,q),result=await outcomeDetail(tx,s,id,this.interventions);
  await tx.auditEvent.create({data:{actor,action:'workspace.outcome.read',target:id,detail:{assignmentId,rootId:q.rootId}}});return result;
 });}
 async outcomeVerify(actor:string,assignmentId:string,id:string,q:OutcomeVerify){return this.risk.run(actor,async tx=>{
  await this.executionScope(tx,actor,assignmentId,id,q,'intervention:verify');
  return new InterventionOutcomeService(this.risk,this.interventions).verify(actor,id,q,tx);
 });}
 async outcomeCorrect(actor:string,assignmentId:string,id:string,q:OutcomeCorrect){return this.risk.run(actor,async tx=>{
  await this.executionScope(tx,actor,assignmentId,id,q,'intervention:verify');
  return new InterventionOutcomeService(this.risk,this.interventions).correct(actor,id,q,tx);
 });}
 async executionDetail(actor:string,assignmentId:string,id:string,q:SectionQuery){return this.run(actor,async tx=>{
  const s=await this.interventionScope(tx,actor,assignmentId,q),result=await executionRead(tx,s,id,this.interventions);
  await tx.auditEvent.create({data:{actor,action:'workspace.execution.read',target:id,detail:{assignmentId,rootId:q.rootId}}});return result;
 });}
 private async executionScope(tx:Prisma.TransactionClient,actor:string,assignmentId:string,id:string,q:SectionQuery&{institutionId:string},permission:string){
  const s=await this.interventionScope(tx,actor,assignmentId,q);requireDirect(s,q.institutionId,permission);
  const {institutionId}=await scopedIntervention(tx,s,id,this.interventions);if(institutionId!==q.institutionId)throw new NotFoundException();
  return s;
 }
 async executionAssign(actor:string,assignmentId:string,id:string,q:ExecutionAssign){return this.risk.run(actor,async tx=>{
  const s=await this.executionScope(tx,actor,assignmentId,id,q,'intervention:assign');
  const allowed=new Set((await executionAssignees(tx,s,q.institutionId)).map(a=>a.id));
  if(q.assignments.some(a=>!allowed.has(a.assigneeId)))throw new NotFoundException();
  return new InterventionExecutionService(this.risk,this.interventions).assign(actor,id,q,tx);
 });}
 async executionTask(actor:string,assignmentId:string,id:string,taskId:string,q:ExecutionTask){return this.risk.run(actor,async tx=>{
  await this.executionScope(tx,actor,assignmentId,id,q,'intervention:work');
  return new InterventionExecutionService(this.risk,this.interventions).task(actor,id,taskId,q,tx);
 });}
 async executionEvidence(actor:string,assignmentId:string,id:string,taskId:string,q:ExecutionEvidence){return this.risk.run(actor,async tx=>{
  await this.executionScope(tx,actor,assignmentId,id,q,'intervention:work');
  return new InterventionExecutionService(this.risk,this.interventions).evidence(actor,id,taskId,q,tx);
 });}
 async executionComplete(actor:string,assignmentId:string,id:string,q:ExecutionComplete){return this.risk.run(actor,async tx=>{
  await this.executionScope(tx,actor,assignmentId,id,q,'intervention:assign');
  return new InterventionExecutionService(this.risk,this.interventions).complete(actor,id,q,tx);
 });}
 async interventionList(actor:string,assignmentId:string,q:SectionQuery){return this.run(actor,async tx=>{
  const s=await this.interventionScope(tx,actor,assignmentId,q),result=await interventionRegister(tx,s,this.interventions);
  await tx.auditEvent.create({data:{actor,action:'workspace.intervention.list',target:q.rootId,detail:{assignmentId,count:result.items.length}}});return result;
 });}
 async interventionDetail(actor:string,assignmentId:string,id:string,q:SectionQuery){return this.run(actor,async tx=>{
  const s=await this.interventionScope(tx,actor,assignmentId,q),result=await interventionDetail(tx,s,id,this.interventions);
  await tx.auditEvent.create({data:{actor,action:'workspace.intervention.read',target:id,detail:{assignmentId,rootId:q.rootId}}});return result;
 });}
 async interventionRecommend(actor:string,assignmentId:string,id:string,q:SectionQuery){return this.run(actor,async tx=>{
  const s=await this.interventionScope(tx,actor,assignmentId,q);await verifiedCase(tx,s,id,this.interventions);
  const scope={institutionId:s.directInstitutionId!,domain:q.domain,purpose:q.purpose};
  const result=await this.interventions.recommend(actor,id,scope,tx);
  const evidence=await tx.riskEvaluation.findMany({where:{id:{in:result.evidence.map(e=>e.id)},indicator:{suppressed:false,value:{not:null}}},select:{id:true,observedValue:true,evaluatedAt:true,ruleVersion:{select:{operator:true,threshold:true}},indicator:{select:{publication:{select:{version:true}},value:true}}}});
  return {...result,evidence};
 });}
 async interventionCreate(actor:string,assignmentId:string,q:InterventionCreate){return this.risk.run(actor,async tx=>{
  const s=await this.interventionScope(tx,actor,assignmentId,q);requireDirect(s,q.institutionId,'intervention:draft');await verifiedCase(tx,s,q.caseId,this.interventions);
  return this.interventions.create(actor,q,tx);
 });}
 async interventionRevise(actor:string,assignmentId:string,id:string,q:InterventionRevise){return this.risk.run(actor,async tx=>{
  const s=await this.interventionScope(tx,actor,assignmentId,q);requireDirect(s,q.institutionId,'intervention:draft');
  const {institutionId}=await scopedIntervention(tx,s,id,this.interventions);if(institutionId!==q.institutionId)throw new NotFoundException();
  return this.interventions.revise(actor,id,q,tx);
 });}
 async interventionAction(actor:string,assignmentId:string,id:string,q:InterventionMutation){return this.risk.run(actor,async tx=>{
  const s=await this.interventionScope(tx,actor,assignmentId,q);requireDirect(s,q.institutionId,q.action==='review'?'intervention:review':'intervention:draft');
  const {institutionId}=await scopedIntervention(tx,s,id,this.interventions);if(institutionId!==q.institutionId)throw new NotFoundException();
  return this.interventions.mutate(actor,id,q,tx);
 });}
 async interventionDecide(actor:string,assignmentId:string,id:string,q:InterventionDecide){return this.risk.run(actor,async tx=>{
  const s=await this.interventionScope(tx,actor,assignmentId,q);requireDirect(s,q.institutionId,'intervention:approve');
  const {institutionId}=await scopedIntervention(tx,s,id,this.interventions);if(institutionId!==q.institutionId||!await tx.approvalAuthority.findFirst({where:{id:q.authorityId,assignmentId}}))throw new NotFoundException();
  return this.interventions.decide(actor,id,q,tx);
 });}
 async section(actor:string,assignmentId:string,section:string,q:SectionQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read'))throw new NotFoundException();
  const permission=section==='priority'?(a.institution?'risk:case:read':'risk:case:geographic:read'):section==='interventions'?(a.institution?'intervention:read':'intervention:geographic:read'):section==='freshness'?'source:read':null;
  if(!permission||!can(a,q.domain,q.purpose,permission))throw new NotFoundException();
  if(section!=='freshness'&&process.env.KEIC_SYNTHETIC_RISK!=='true')throw new ForbiddenException('Synthetic risk only');
  const {root,schools}=await this.sectionScope(tx,a,q),scope={domain:q.domain,purpose:q.purpose};
  let result;
  if(section==='priority'){
   if(a.institution){const r=await this.cases.list(actor,{...scope,institutionId:root.id,periodId:q.periodId,limit:100},tx);const active=r.items.filter(c=>!['CLOSED','RESOLVED','DISMISSED'].includes(c.state));result={items:active.map(c=>({id:c.id,institution:{id:root.id,name:root.name},rule:c.rule.name,severity:c.severity,state:c.state,assigned:!!c.ownerId,overdue:!!c.reviewDueAt&&c.reviewDueAt<=new Date(),reviewDueAt:c.reviewDueAt})),activeCount:active.length,overdueCount:active.filter(c=>c.reviewDueAt&&c.reviewDueAt<=new Date()).length,truncated:r.items.length===100};}
   else result=await this.priority.read(actor,{...scope,rootId:root.id,periodId:q.periodId,limit:100},tx);
  }else if(section==='interventions'){
   if(a.institution)result={total:await this.interventions.dashboard(actor,{...scope,institutionId:root.id},tx,q.periodId),items:[]};
   else result=await this.interventionGeo.read(actor,{...scope,rootId:root.id,periodId:q.periodId,groupBy:groupFor(root.tier)},tx);
  }else{
   const pub=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}});
   if(!pub?.synthetic)throw new NotFoundException();
   const entries=await tx.publicationEntry.findMany({where:{publicationId:pub.id,fact:{institutionId:{in:schools},periodId:q.periodId,domain:q.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:q.domain}}}}}},select:{fact:{select:{institutionId:true,snapshot:{select:{observedAt:true,batch:{select:{source:{select:{id:true,code:true,refreshHours:true}}}}}}}}},take:10001});
   if(entries.length>10000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')))throw new ServiceUnavailableException('Source limit');
   const sources=new Map<string,{sourceCode:string;refreshHours:number|null;oldest:Date;latest:Date;schools:Set<string>;invalid:boolean}>(),now=new Date();
   for(const e of entries){const s=e.fact.snapshot.batch.source,at=e.fact.snapshot.observedAt;
    let v=sources.get(s.id);if(!v){v={sourceCode:s.code,refreshHours:s.refreshHours,oldest:at,latest:at,schools:new Set(),invalid:false};sources.set(s.id,v);}
    v.schools.add(e.fact.institutionId);if(at<v.oldest)v.oldest=at;if(at>v.latest)v.latest=at;if(at>now)v.invalid=true;
   }
   result={asOf:now.toISOString(),sources:[...sources.values()].map(s=>({sourceCode:s.sourceCode,refreshHours:s.refreshHours,oldestObservedAt:s.oldest.toISOString(),latestObservedAt:s.latest.toISOString(),reportingInstitutions:s.schools.size,...(s.invalid?{status:'INVALID_OBSERVATION',ageHours:null}:freshness(s.oldest,now,s.refreshHours))})),interpretation:'OBSERVED_SOURCE_FRESHNESS_NOT_EXPECTED_SOURCE_COMPLETENESS'};
  }
  await tx.auditEvent.create({data:{actor,action:'workspace.section.read',target:root.id,detail:{assignmentId,section,domain:q.domain,purpose:q.purpose}}});
  return {section,root:{id:root.id,code:root.code,name:root.name,tier:root.tier},result,synthetic:true};
 });}
 private async scenarioScope(tx:Prisma.TransactionClient,actor:string,assignmentId:string,q:DataQuery){
  if(process.env.KEIC_SYNTHETIC_SCENARIOS!=='true')throw new ForbiddenException('Synthetic scenarios disabled');
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,'scenario:read')||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read')||!a.institution&&!can(a,q.domain,q.purpose,'scenario:institution:read'))throw new NotFoundException();
  const {schools}=await this.sectionScope(tx,a,q);
  const s:ScenarioScope={actor,assignmentId,organisationId:a.organisationId,rootId:q.rootId,periodId:q.periodId,domain:q.domain,purpose:q.purpose,can:p=>can(a,q.domain,q.purpose,p)};
  const load=(v:BaselineQuery)=>{if(v.rootId!==s.rootId||v.periodId!==s.periodId||v.domain!==s.domain||v.purpose!==s.purpose)throw new NotFoundException();return loadScenarioBaseline(tx,v,schools);};
  return {s,load};
 }
 async policySimulation(actor:string,assignmentId:string,q:PolicyRequest){return this.run(actor,async tx=>{
  if(q.domain!=='LEARNERS')throw new NotFoundException();
  // Each domain must independently resolve through the same selected assignment and purpose.
  const learners=await this.scenarioScope(tx,actor,assignmentId,q);
  const workforce=await this.scenarioScope(tx,actor,assignmentId,{...q,domain:'WORKFORCE'});
  const infrastructure=await this.scenarioScope(tx,actor,assignmentId,{...q,domain:'INFRASTRUCTURE'});
  if(!workforce.s.can('scenario:optimise')||!infrastructure.s.can('scenario:optimise'))throw new NotFoundException();
  const result=await evaluatePolicy(q,v=>v.domain==='LEARNERS'?learners.load(v):v.domain==='WORKFORCE'?workforce.load(v):infrastructure.load(v));
  await tx.auditEvent.create({data:{actor,action:'workspace.policy.simulate',target:q.rootId,detail:{assignmentId,purpose:q.purpose,periodId:q.periodId,publicationVersion:q.publicationVersion,baselineDigest:result.baselineDigest,resultDigest:result.resultDigest,policyVersion:result.policyVersion}}});
  return result;
 });}
 async optimise(actor:string,assignmentId:string,q:OptimisationRequest){return this.run(actor,async tx=>{
  const {s,load}=await this.scenarioScope(tx,actor,assignmentId,q);
  if(!s.can('scenario:optimise'))throw new NotFoundException();
  const result=evaluateAllocation(await load(q),q);
  await tx.auditEvent.create({data:{actor,action:'workspace.optimisation.evaluate',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose,baselineDigest:q.baselineDigest,proposalDigest:result.proposalDigest,policyVersion:result.policyVersion,status:result.status}}});
  return result;
 });}
 async saveOptimisation(actor:string,assignmentId:string,q:OptimisationSaveRequest){return this.dataWrite(actor,async tx=>{
  const {s,load}=await this.scenarioScope(tx,actor,assignmentId,q);
  if(!s.can('scenario:optimise')||!s.can('scenario:draft'))throw new NotFoundException();
  const result=evaluateAllocation(await load(q),q);
  if(!result.assumptions||result.proposalDigest!==q.proposalDigest)throw new ConflictException('Proposal changed or no improvement');
  const saved=await scenarioCreate(tx,s,{...q,assumptions:result.assumptions},load,{policy:result.policy,policyVersion:result.policyVersion,proposalDigest:result.proposalDigest});
  await tx.auditEvent.create({data:{actor,action:'workspace.optimisation.save',target:saved.id,detail:{assignmentId,domain:q.domain,purpose:q.purpose,policyVersion:result.policyVersion,proposalDigest:result.proposalDigest,maxTransferredUnits:q.maxTransferredUnits}}});
  return saved;
 });}
 async scenarioBaseline(actor:string,assignmentId:string,q:ScenarioBaselineRequest){return this.run(actor,async tx=>{
  const {load}=await this.scenarioScope(tx,actor,assignmentId,q),baseline=await load(q);
  await tx.auditEvent.create({data:{actor,action:'workspace.scenario.baseline',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose,publicationVersion:q.publicationVersion,baselineDigest:digest(baseline)}}});
  return {baseline,baselineDigest:digest(baseline),synthetic:true};
 });}
 async scenarioList(actor:string,assignmentId:string,q:DataQuery){return this.run(actor,async tx=>{const {s}=await this.scenarioScope(tx,actor,assignmentId,q);return scenarioList(tx,s);});}
 async scenarioDetail(actor:string,assignmentId:string,id:string,q:DataQuery){return this.run(actor,async tx=>{const {s,load}=await this.scenarioScope(tx,actor,assignmentId,q);return scenarioDetail(tx,s,id,load);});}
 async scenarioCreate(actor:string,assignmentId:string,q:ScenarioCreateRequest){return this.dataWrite(actor,async tx=>{const {s,load}=await this.scenarioScope(tx,actor,assignmentId,q);return scenarioCreate(tx,s,q,load);});}
 async scenarioDecide(actor:string,assignmentId:string,id:string,q:ScenarioDecisionRequest){return this.dataWrite(actor,async tx=>{const {s,load}=await this.scenarioScope(tx,actor,assignmentId,q);return scenarioDecide(tx,s,id,q,load);});}
 private async modelScope(tx:Prisma.TransactionClient,actor:string,assignmentId:string,q:DataQuery){
  if(process.env.KEIC_SYNTHETIC_FORECAST!=='true')throw new ForbiddenException('Synthetic evaluation disabled');
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,'model:read')||!can(a,q.domain,q.purpose,'forecast:read')||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read'))throw new NotFoundException();
  await this.sectionScope(tx,a,q);
  const s:ModelScope={actor,assignmentId,organisationId:a.organisationId,rootId:q.rootId,periodId:q.periodId,domain:q.domain,purpose:q.purpose,can:p=>can(a,q.domain,q.purpose,p)};
  const evaluate=(v:ForecastQuery)=>{if(v.rootId!==s.rootId||v.periodId!==s.periodId||v.domain!==s.domain||v.purpose!==s.purpose)throw new NotFoundException();return forecastRead(tx,actor,assignmentId,v,periodId=>this.sectionScope(tx,a,{...v,periodId}));};
  return {s,evaluate};
 }
 async registryList(actor:string,assignmentId:string,q:DataQuery){return this.run(actor,async tx=>{const {s}=await this.modelScope(tx,actor,assignmentId,q);return registryList(tx,s);});}
 async registryCreate(actor:string,assignmentId:string,q:RegistryCreateRequest){return this.dataWrite(actor,async tx=>{const {s,evaluate}=await this.modelScope(tx,actor,assignmentId,q);return registryCreate(tx,s,q,evaluate);});}
 async registryDetail(actor:string,assignmentId:string,id:string,q:DataQuery){return this.run(actor,async tx=>{const {s,evaluate}=await this.modelScope(tx,actor,assignmentId,q);return registryDetail(tx,s,id,evaluate);});}
 async registryDecide(actor:string,assignmentId:string,id:string,q:RegistryDecisionRequest){return this.dataWrite(actor,async tx=>{const {s,evaluate}=await this.modelScope(tx,actor,assignmentId,q);return registryDecide(tx,s,id,q,evaluate);});}
 async registryMonitor(actor:string,assignmentId:string,id:string,q:DataQuery){return this.dataWrite(actor,async tx=>{const {s,evaluate}=await this.modelScope(tx,actor,assignmentId,q);return registryMonitor(tx,s,id,evaluate);});}
 async modelMonitor(actor:string,assignmentId:string,q:ModelMonitorQuery){return this.dataWrite(actor,async tx=>{const {s,evaluate}=await this.modelScope(tx,actor,assignmentId,q);return modelMonitor(tx,s,q,evaluate);});}
 async modelList(actor:string,assignmentId:string,q:DataQuery){return this.run(actor,async tx=>{const {s}=await this.modelScope(tx,actor,assignmentId,q);return modelList(tx,s);});}
 async modelCreate(actor:string,assignmentId:string,q:ModelCreateRequest){return this.dataWrite(actor,async tx=>{const {s,evaluate}=await this.modelScope(tx,actor,assignmentId,q);return modelCreate(tx,s,q,evaluate);});}
 async modelDetail(actor:string,assignmentId:string,id:string,q:DataQuery){return this.run(actor,async tx=>{const {s,evaluate}=await this.modelScope(tx,actor,assignmentId,q);return modelDetail(tx,s,id,evaluate);});}
 async modelDecide(actor:string,assignmentId:string,id:string,q:ModelDecisionRequest){return this.dataWrite(actor,async tx=>{const {s,evaluate}=await this.modelScope(tx,actor,assignmentId,q);return modelDecide(tx,s,id,q,evaluate);});}
 async forecast(actor:string,assignmentId:string,q:ForecastRequest){return this.run(actor,async tx=>{
  if(process.env.KEIC_SYNTHETIC_FORECAST!=='true')throw new ForbiddenException('Synthetic forecasts disabled');
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,'forecast:read')||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read'))throw new NotFoundException();
  const r=await forecastRead(tx,actor,assignmentId,q,periodId=>this.sectionScope(tx,a,{...q,periodId}));
  await tx.auditEvent.create({data:{actor,action:'workspace.forecast.evaluate',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose,periodId:q.periodId,publicationVersion:q.publicationVersion,measure:q.measure,status:r.status,policyVersion:r.policy.version}}});
  return {...r,evidenceDigest:digest(r)};
 });}
 private async reportingScope(tx:Prisma.TransactionClient,actor:string,assignmentId:string,q:DataQuery):Promise<ReportingScope>{
  if(process.env.KEIC_SYNTHETIC_REPORTS!=='true')throw new ForbiddenException('Synthetic reporting disabled');
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,'report:read')||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read'))throw new NotFoundException();
  await this.sectionScope(tx,a,q);
  return {actor,assignmentId,organisationId:a.organisationId,rootId:q.rootId,periodId:q.periodId,domain:q.domain,purpose:q.purpose,can:p=>can(a,q.domain,q.purpose,p)};
 }
 async savedReports(actor:string,assignmentId:string,q:DataQuery){return this.run(actor,async tx=>reportRegister(tx,await this.reportingScope(tx,actor,assignmentId,q)));}
 async savedReportDetail(actor:string,assignmentId:string,id:string,q:DataQuery){return this.run(actor,async tx=>reportDetail(tx,await this.reportingScope(tx,actor,assignmentId,q),id,query=>this.qualityReport(tx,actor,assignmentId,query)));}
 async savedReportCreate(actor:string,assignmentId:string,q:SavedReportCreate){return this.dataWrite(actor,async tx=>reportCreate(tx,await this.reportingScope(tx,actor,assignmentId,q),q,query=>this.qualityReport(tx,actor,assignmentId,query)));}
 async savedReportMutate(actor:string,assignmentId:string,id:string,q:SavedReportMutation){return this.dataWrite(actor,async tx=>reportMutate(tx,await this.reportingScope(tx,actor,assignmentId,q),id,q,query=>this.qualityReport(tx,actor,assignmentId,query)));}
 async savedReportDownload(actor:string,assignmentId:string,id:string,q:SavedReportDownload){return this.run(actor,async tx=>reportDownload(tx,await this.reportingScope(tx,actor,assignmentId,q),id,q.format,query=>this.qualityReport(tx,actor,assignmentId,query)));}
 private async qualityReport(tx:Prisma.TransactionClient,actor:string,assignmentId:string,q:ReportQuery&{template?:string}):Promise<ReportPayload>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];if(!a)throw new NotFoundException();
  if(q.template==='ENROLMENT_PROFILE'){const {root,schools}=await this.sectionScope(tx,a,q);return enrolmentProfile(tx,q,root,schools);}
  const report=await this.report(actor,assignmentId,{...q,geometryMode:'NONE'},tx);
  const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
  if(!latest||latest.version!==q.publicationVersion)throw new ConflictException('Export requires current publication');
  const schoolIds=report.kind==='INSTITUTION'?[q.rootId]:(await this.sectionScope(tx,a,q)).schools;
  const complete=(s:{status:string;value:string|null;expectedInstitutions:number;reportingInstitutions:number;missingMeasureRows:number})=>s.status==='AVAILABLE'&&s.value!==null&&s.expectedInstitutions>0&&s.reportingInstitutions===s.expectedInstitutions&&s.missingMeasureRows===0;
  if(!complete(report.total)||report.kind==='GEOGRAPHIC'&&(report.unmappedInstitutionCount>0||report.items.some(i=>!complete(i.statistics))))throw new ConflictException('Export quality gate: incomplete, suppressed or unmapped data');
  const entries=await tx.publicationEntry.findMany({where:{publicationId:latest.id,fact:{institutionId:{in:schoolIds},periodId:q.periodId,domain:q.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:q.domain}}}}}},select:{factId:true,fact:{select:{snapshot:{select:{observedAt:true,batch:{select:{source:{select:{refreshHours:true,code:true}}}}}}}}},take:10001});
  const now=new Date();if(!entries.length||entries.length>10000||entries.some(e=>{const x=e.fact.snapshot,h=x.batch.source.refreshHours,age=(+now-+x.observedAt)/3600000;return !x.batch.source.code.startsWith('DEMO-')||h===null||age<0||age>h;}))throw new ConflictException('Export quality gate: source freshness unavailable or stale');
  const rows=[{name:report.root!.name,code:report.root!.code,statistics:report.total},...(report.kind==='GEOGRAPHIC'?report.items:[])];

  if(rows.length>5001)throw new ServiceUnavailableException('Report row limit');
  const p=await tx.academicPeriod.findUniqueOrThrow({where:{id:q.periodId},select:{code:true}});
  const dates=entries.map(e=>e.fact.snapshot.observedAt.toISOString()).sort();
  const dimensions=canonical(JSON.parse(q.dimensions??'{}'));
  const lineageDigest=reportDigest({ids:entries.map(e=>e.factId).sort(),publication:latest.id} as unknown as ReportPayload);
  return {rootName:report.root!.name,rootCode:report.root!.code,periodCode:p.code,publicationVersion:latest.version,metric:q.metric,metricVersion:metric(q.metric)!.version,dimensions,domain:q.domain,purpose:q.purpose,rows:rows.map(r=>({code:r.code,name:r.name,unit:r.statistics.unit,value:r.statistics.value!,reporting:r.statistics.reportingInstitutions,expected:r.statistics.expectedInstitutions,coverage:r.statistics.coveragePercent!})),lineageDigest,oldestObservation:dates[0],latestObservation:dates.at(-1)!};
 }
 async exportReport(actor:string,assignmentId:string,q:ReportQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];if(!a||!can(a,q.domain,q.purpose,'report:export'))throw new NotFoundException();
  const p=await this.qualityReport(tx,actor,assignmentId,q);
  const csv=exportCsv([['environment','publication_version','period_id','domain','metric','area_code','area','unit','value','status','reporting','expected','coverage_percent'],...p.rows.map(r=>['SYNTHETIC_DRAFT',q.publicationVersion,q.periodId,q.domain,q.metric,r.code,r.name,r.unit,Number(r.value),'AVAILABLE',r.reporting,r.expected,Number(r.coverage)])]);
  await tx.auditEvent.create({data:{actor,action:'workspace.report.export',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose,metric:q.metric,publicationVersion:q.publicationVersion,rows:p.rows.length,synthetic:true}}});
  return {filename:'KEIC-SYNTHETIC-'+q.metric+'-v'+q.publicationVersion+'.csv',csv,synthetic:true};
 });}
 async report(actor:string,assignmentId:string,q:ReportQuery,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read')||metric(q.metric)?.domain!==q.domain)throw new NotFoundException();
  if(a.institution){
   if(q.rootId!==a.institution.id)throw new NotFoundException();
   const result=await this.intelligence.evaluate(actor,{institutionId:q.rootId,domain:q.domain,purpose:q.purpose,metric:q.metric,periodId:q.periodId,publicationVersion:q.publicationVersion,dimensions:q.dimensions},tx);
   return {kind:'INSTITUTION' as const,root:rootOf(a),total:result,synthetic:true};
  }
  // Geographic drill-through uses the exact authorised school row, not a direct HOI grant.
  const school=await tx.institution.findUnique({where:{id:q.rootId},select:{id:true,code:true,name:true}});
  if(school){
   if(!school.code.startsWith('DEMO-'))throw new NotFoundException();
   const {schools}=await this.sectionScope(tx,a,{...q,rootId:a.jurisdictionId!});
   if(!schools.includes(school.id))throw new NotFoundException();
   const now=new Date();
   const membership=await tx.institutionJurisdictionMembership.findFirst({where:{institutionId:school.id,authorityScheme:a.authorityScheme,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]}});
   if(!membership)throw new NotFoundException();
   const report=await this.geo.evaluate(actor,{...q,rootId:membership.jurisdictionId,groupBy:'INSTITUTION'},tx);
   const item=report.items.find(i=>i.id===school.id);
   if(!item)throw new NotFoundException();
   await tx.auditEvent.create({data:{actor,action:'workspace.institution.read',target:school.id,detail:{assignmentId,domain:q.domain,purpose:q.purpose}}});
   return {kind:'INSTITUTION' as const,root:{...school,tier:'INSTITUTION' as const},total:item.statistics,synthetic:true};
  }
  const now=new Date(),period=await tx.academicPeriod.findUnique({where:{id:q.periodId}});
  if(!period?.code.startsWith('DEMO-'))throw new NotFoundException();
  const links=await tx.jurisdictionRelationship.findMany({where:{authorityScheme:a.authorityScheme,OR:[{validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},{validFrom:{lt:period.endsAt},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]}]},take:20001});
  if(links.length>20000)throw new ServiceUnavailableException('Topology limit');
  const current=topology(links.filter(l=>l.validFrom<=now&&(!l.validUntil||l.validUntil>now)));
  const historical=topology(links.filter(l=>l.validFrom<=period.startsAt&&(!l.validUntil||l.validUntil>=period.endsAt)));
  const same=(id:string)=>{let p:string|undefined=id;while(p){if(current.parents.get(p)!==historical.parents.get(p))return false;p=current.parents.get(p);}return true;};
  if(!same(a.jurisdictionId!)||!same(q.rootId)||!current.descendants(a.jurisdictionId!).has(q.rootId)||!historical.descendants(a.jurisdictionId!).has(q.rootId))throw new NotFoundException();
  const root=await tx.jurisdiction.findUnique({where:{id:q.rootId}});
  if(!root?.code.startsWith('DEMO-')||root.tier==='INSTITUTION')throw new NotFoundException();
  const report=await this.geo.evaluate(actor,{...q,groupBy:groupFor(root.tier)},tx);
  await tx.auditEvent.create({data:{actor,action:'workspace.report.read',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose}}});
  return {kind:'GEOGRAPHIC' as const,...report};
 };return existingTx?work(existingTx):this.run(actor,work);}
}
@ApiTags('workspace') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('workspace')
export class WorkspaceController{
 constructor(private service:WorkspaceService){}
 @Get('contexts') @Header('Cache-Control','no-store') bootstrap(@Req() r:ActorRequest){return this.service.bootstrap(r.actor);}
 @Get(':assignmentId/sections/:section') @Header('Cache-Control','no-store') section(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('section') section:string,@Query() q:SectionQuery){return this.service.section(r.actor,id,section,q);}
 @Get(':assignmentId/cases/:caseId') @Header('Cache-Control','no-store') caseDetail(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('caseId',ParseUUIDPipe) caseId:string,@Query() q:SectionQuery){return this.service.caseDetail(r.actor,id,caseId,q);}
 @Post(':assignmentId/cases/:caseId/actions') @Header('Cache-Control','no-store') caseAction(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('caseId',ParseUUIDPipe) caseId:string,@Body() q:CaseMutation){return this.service.caseAction(r.actor,id,caseId,q);}
 @Get(':assignmentId/interventions') @Header('Cache-Control','no-store') interventionList(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:SectionQuery){return this.service.interventionList(r.actor,id,q);}
 @Get(':assignmentId/interventions/recommendations/:caseId') @Header('Cache-Control','no-store') interventionRecommend(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('caseId',ParseUUIDPipe) caseId:string,@Query() q:SectionQuery){return this.service.interventionRecommend(r.actor,id,caseId,q);}
 @Post(':assignmentId/interventions') @Header('Cache-Control','no-store') interventionCreate(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:InterventionCreate){return this.service.interventionCreate(r.actor,id,q);}
 @Get(':assignmentId/interventions/:interventionId') @Header('Cache-Control','no-store') interventionDetail(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Query() q:SectionQuery){return this.service.interventionDetail(r.actor,id,iid,q);}
 @Post(':assignmentId/interventions/:interventionId/revise') @Header('Cache-Control','no-store') interventionRevise(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Body() q:InterventionRevise){return this.service.interventionRevise(r.actor,id,iid,q);}
 @Post(':assignmentId/interventions/:interventionId/actions') @Header('Cache-Control','no-store') interventionAction(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Body() q:InterventionMutation){return this.service.interventionAction(r.actor,id,iid,q);}
 @Post(':assignmentId/interventions/:interventionId/decisions') @Header('Cache-Control','no-store') interventionDecide(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Body() q:InterventionDecide){return this.service.interventionDecide(r.actor,id,iid,q);}
 @Get(':assignmentId/interventions/:interventionId/execution') @Header('Cache-Control','no-store') executionDetail(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Query() q:SectionQuery){return this.service.executionDetail(r.actor,id,iid,q);}
 @Post(':assignmentId/interventions/:interventionId/assign') @Header('Cache-Control','no-store') executionAssign(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Body() q:ExecutionAssign){return this.service.executionAssign(r.actor,id,iid,q);}
 @Post(':assignmentId/interventions/:interventionId/tasks/:taskId/actions') @Header('Cache-Control','no-store') executionTask(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Param('taskId',ParseUUIDPipe) tid:string,@Body() q:ExecutionTask){return this.service.executionTask(r.actor,id,iid,tid,q);}
 @Post(':assignmentId/interventions/:interventionId/tasks/:taskId/evidence') @Header('Cache-Control','no-store') executionEvidence(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Param('taskId',ParseUUIDPipe) tid:string,@Body() q:ExecutionEvidence){return this.service.executionEvidence(r.actor,id,iid,tid,q);}
 @Post(':assignmentId/interventions/:interventionId/complete') @Header('Cache-Control','no-store') executionComplete(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Body() q:ExecutionComplete){return this.service.executionComplete(r.actor,id,iid,q);}
 @Get(':assignmentId/interventions/:interventionId/outcomes') @Header('Cache-Control','no-store') outcomeDetail(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Query() q:SectionQuery){return this.service.outcomeDetail(r.actor,id,iid,q);}
 @Post(':assignmentId/interventions/:interventionId/outcomes') @Header('Cache-Control','no-store') outcomeVerify(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Body() q:OutcomeVerify){return this.service.outcomeVerify(r.actor,id,iid,q);}
 @Post(':assignmentId/interventions/:interventionId/outcome-actions') @Header('Cache-Control','no-store') outcomeCorrect(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('interventionId',ParseUUIDPipe) iid:string,@Body() q:OutcomeCorrect){return this.service.outcomeCorrect(r.actor,id,iid,q);}
 @Get(':assignmentId/data') @Header('Cache-Control','no-store') dataRegister(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:DataQuery){return this.service.dataRegister(r.actor,id,q);}
 @Post(':assignmentId/data/school-master/preview') @Header('Cache-Control','no-store') schoolMasterPreview(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:DataFile){return this.service.schoolMasterPreview(r.actor,id,q);}
 @Post(':assignmentId/data/file') @Header('Cache-Control','no-store') dataFile(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:DataFile){return this.service.dataFile(r.actor,id,q);}
 @Post(':assignmentId/data') @Header('Cache-Control','no-store') dataCreate(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:DataCsv){return this.service.dataCreate(r.actor,id,q);}
 @Get(':assignmentId/data/:batchId') @Header('Cache-Control','no-store') dataDetail(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('batchId',ParseUUIDPipe) bid:string,@Query() q:DataQuery){return this.service.dataDetail(r.actor,id,bid,q);}
 @Post(':assignmentId/data/:batchId/actions') @Header('Cache-Control','no-store') dataAction(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('batchId',ParseUUIDPipe) bid:string,@Body() q:DataAction){return this.service.dataAction(r.actor,id,bid,q);}
 @Post(':assignmentId/data/corrections') @Header('Cache-Control','no-store') dataCorrection(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:DataCorrection){return this.service.dataCorrection(r.actor,id,q);}
 @Get(':assignmentId/rules') @Header('Cache-Control','no-store') rules(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:DataQuery){return this.service.rules(r.actor,id,q);}
 @Post(':assignmentId/rules') @Header('Cache-Control','no-store') ruleDraft(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:RuleDraft){return this.service.ruleDraft(r.actor,id,q);}
 @Post(':assignmentId/rules/:ruleId/revise') @Header('Cache-Control','no-store') ruleRevise(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('ruleId',ParseUUIDPipe) rid:string,@Body() q:RuleRevision){return this.service.ruleRevise(r.actor,id,rid,q);}
 @Post(':assignmentId/rules/:ruleId/decisions') @Header('Cache-Control','no-store') ruleDecision(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('ruleId',ParseUUIDPipe) rid:string,@Body() q:RuleDecision){return this.service.ruleDecision(r.actor,id,rid,q);}
 @Get(':assignmentId/inbox') @Header('Cache-Control','no-store') inbox(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:DataQuery){return this.service.inbox(r.actor,id,q);}
 @Post(':assignmentId/inbox/:notificationId/read') @Header('Cache-Control','no-store') inboxRead(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('notificationId',ParseUUIDPipe) nid:string,@Body() q:DataQuery){return this.service.inboxRead(r.actor,id,nid,q);}
 @Get(':assignmentId/seismograph') @Header('Cache-Control','no-store') seismograph(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:SeismographQuery){return this.service.seismograph(r.actor,id,q);}
 @Post(':assignmentId/research') @Header('Cache-Control','no-store') research(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:ResearchQuery){return this.service.research(r.actor,id,q);}
 @Get(':assignmentId/genome') @Header('Cache-Control','no-store') genome(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:GenomeQuery){return this.service.genome(r.actor,id,q);}
 @Get(':assignmentId/inclusion') @Header('Cache-Control','no-store') inclusion(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:InclusionQuery){return this.service.inclusion(r.actor,id,q);}
 @Get(':assignmentId/pathways') @Header('Cache-Control','no-store') pathway(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:PathwayQuery){return this.service.pathway(r.actor,id,q);}
 @Get(':assignmentId/advanced') @Header('Cache-Control','no-store') advancedProfile(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:AdvancedProfileQuery){return this.service.advancedProfile(r.actor,id,q);}
 @Get(':assignmentId/institutions/:schoolId/identity') @Header('Cache-Control','no-store') institutionIdentity(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('schoolId',ParseUUIDPipe) sid:string,@Query() q:DataQuery){return this.service.institutionIdentity(r.actor,id,sid,q);}
 @Get(':assignmentId/administration') @Header('Cache-Control','no-store') administration(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:DataQuery){return this.service.administration(r.actor,id,q);}
 @Get(':assignmentId/activity') @Header('Cache-Control','no-store') activity(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:DataQuery){return this.service.activity(r.actor,id,q);}
 @Get(':assignmentId/export') @Header('Cache-Control','no-store') exportReport(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:ReportQuery){return this.service.exportReport(r.actor,id,q);}
 @Get(':assignmentId/qa') @Header('Cache-Control','no-store') qaList(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:DataQuery){return this.service.qaList(r.actor,id,q);}
 @Get(':assignmentId/qa/:visitId') @Header('Cache-Control','no-store') qaDetail(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('visitId',ParseUUIDPipe) vid:string,@Query() q:DataQuery){return this.service.qaDetail(r.actor,id,vid,q);}
 @Post(':assignmentId/qa') @Header('Cache-Control','no-store') qaCreate(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:QaCreateQuery){return this.service.qaCreate(r.actor,id,q);}
 @Post(':assignmentId/qa/:visitId/actions') @Header('Cache-Control','no-store') qaMutate(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('visitId',ParseUUIDPipe) vid:string,@Body() q:QaMutationQuery){return this.service.qaMutate(r.actor,id,vid,q);}
 @Post(':assignmentId/scenarios/optimise') @Header('Cache-Control','no-store') optimise(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:OptimisationRequest){return this.service.optimise(r.actor,id,q);}
 @Post(':assignmentId/scenarios/optimise/save') @Header('Cache-Control','no-store') saveOptimisation(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:OptimisationSaveRequest){return this.service.saveOptimisation(r.actor,id,q);}
 @Post(':assignmentId/policy-simulation') @Header('Cache-Control','no-store') policySimulation(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:PolicyRequest){return this.service.policySimulation(r.actor,id,q);}
 @Get(':assignmentId/scenarios/baseline') @Header('Cache-Control','no-store') scenarioBaseline(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:ScenarioBaselineRequest){return this.service.scenarioBaseline(r.actor,id,q);}
 @Get(':assignmentId/scenarios') @Header('Cache-Control','no-store') scenarioList(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:DataQuery){return this.service.scenarioList(r.actor,id,q);}
 @Post(':assignmentId/scenarios') @Header('Cache-Control','no-store') scenarioCreate(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:ScenarioCreateRequest){return this.service.scenarioCreate(r.actor,id,q);}
 @Get(':assignmentId/scenarios/:runId') @Header('Cache-Control','no-store') scenarioDetail(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('runId',ParseUUIDPipe) rid:string,@Query() q:DataQuery){return this.service.scenarioDetail(r.actor,id,rid,q);}
 @Post(':assignmentId/scenarios/:runId/actions') @Header('Cache-Control','no-store') scenarioDecide(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('runId',ParseUUIDPipe) rid:string,@Body() q:ScenarioDecisionRequest){return this.service.scenarioDecide(r.actor,id,rid,q);}
 @Get(':assignmentId/model-registry') @Header('Cache-Control','no-store') registryList(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:DataQuery){return this.service.registryList(r.actor,id,q);}
 @Post(':assignmentId/model-registry') @Header('Cache-Control','no-store') registryCreate(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:RegistryCreateRequest){return this.service.registryCreate(r.actor,id,q);}
 @Get(':assignmentId/model-registry/:modelId') @Header('Cache-Control','no-store') registryDetail(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('modelId',ParseUUIDPipe) mid:string,@Query() q:DataQuery){return this.service.registryDetail(r.actor,id,mid,q);}
 @Post(':assignmentId/model-registry/:modelId/actions') @Header('Cache-Control','no-store') registryDecide(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('modelId',ParseUUIDPipe) mid:string,@Body() q:RegistryDecisionRequest){return this.service.registryDecide(r.actor,id,mid,q);}
 @Post(':assignmentId/model-registry/:modelId/monitor') @Header('Cache-Control','no-store') registryMonitor(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('modelId',ParseUUIDPipe) mid:string,@Body() q:DataQuery){return this.service.registryMonitor(r.actor,id,mid,q);}
 @Post(':assignmentId/models/monitor') @Header('Cache-Control','no-store') modelMonitor(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:ModelMonitorQuery){return this.service.modelMonitor(r.actor,id,q);}
 @Get(':assignmentId/models') @Header('Cache-Control','no-store') modelList(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:DataQuery){return this.service.modelList(r.actor,id,q);}
 @Post(':assignmentId/models') @Header('Cache-Control','no-store') modelCreate(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:ModelCreateRequest){return this.service.modelCreate(r.actor,id,q);}
 @Get(':assignmentId/models/:evaluationId') @Header('Cache-Control','no-store') modelDetail(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('evaluationId',ParseUUIDPipe) eid:string,@Query() q:DataQuery){return this.service.modelDetail(r.actor,id,eid,q);}
 @Post(':assignmentId/models/:evaluationId/actions') @Header('Cache-Control','no-store') modelDecide(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('evaluationId',ParseUUIDPipe) eid:string,@Body() q:ModelDecisionRequest){return this.service.modelDecide(r.actor,id,eid,q);}
 @Get(':assignmentId/forecast') @Header('Cache-Control','no-store') forecast(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:ForecastRequest){return this.service.forecast(r.actor,id,q);}
 @Get(':assignmentId/reports') @Header('Cache-Control','no-store') savedReports(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:DataQuery){return this.service.savedReports(r.actor,id,q);}
 @Post(':assignmentId/reports') @Header('Cache-Control','no-store') savedReportCreate(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Body() q:SavedReportCreate){return this.service.savedReportCreate(r.actor,id,q);}
 @Get(':assignmentId/reports/:reportId') @Header('Cache-Control','no-store') savedReportDetail(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('reportId',ParseUUIDPipe) rid:string,@Query() q:DataQuery){return this.service.savedReportDetail(r.actor,id,rid,q);}
 @Post(':assignmentId/reports/:reportId/actions') @Header('Cache-Control','no-store') savedReportMutate(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('reportId',ParseUUIDPipe) rid:string,@Body() q:SavedReportMutation){return this.service.savedReportMutate(r.actor,id,rid,q);}
 @Get(':assignmentId/reports/:reportId/download') @Header('Cache-Control','no-store') savedReportDownload(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Param('reportId',ParseUUIDPipe) rid:string,@Query() q:SavedReportDownload){return this.service.savedReportDownload(r.actor,id,rid,q);}
 @Get(':assignmentId/report') @Header('Cache-Control','no-store') report(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:ReportQuery){return this.service.report(r.actor,id,q);}
}
