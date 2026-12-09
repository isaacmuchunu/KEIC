import {Prisma,Domain,ReportDocument} from '@prisma/client';
import {BadRequestException,ConflictException,ForbiddenException,NotFoundException,HttpException} from '@nestjs/common';
import {IsIn,IsInt,IsOptional,IsString,IsUUID,Length,Min,Max} from 'class-validator';
import {randomUUID,createHash} from 'node:crypto';
import {templates,reportActions,reportTransitions,reportPermissions,reportDigest,type Template,type ReportAction,type ReportPayload} from './domain/report-document';
import {renderReport,type ReportFormat} from './domain/report-render';
export class ReportCreate{
 @IsString() @Length(5,120) title:string;
 @IsIn(templates) template:Template;
 @IsOptional() @IsUUID() predecessorId?:string;
}
export class ReportMutation{
 @IsIn(reportActions) action:ReportAction;
 @IsInt() @Min(0) @Max(3) expectedVersion:number;
 @IsString() @Length(5,500) rationale:string;
}
export class ReportDownload{
 @IsIn(['PDF','XLSX','CSV']) format:ReportFormat;
}
export interface ReportingScope{actor:string;assignmentId:string;organisationId:string;rootId:string;periodId:string;domain:Domain;purpose:string;can:(p:string)=>boolean}
type ReportQuery={rootId:string;periodId:string;domain:Domain;purpose:string;publicationVersion:number;metric:string;dimensions?:string;template?:string};
type Quality=(q:ReportQuery)=>Promise<ReportPayload>;
const scope=(s:ReportingScope)=>({organisationId:s.organisationId,rootId:s.rootId,periodId:s.periodId,domain:s.domain,purpose:s.purpose});
const audit=(s:ReportingScope)=>({assignmentId:s.assignmentId,domain:s.domain,purpose:s.purpose,rootId:s.rootId});
async function find(tx:Prisma.TransactionClient,s:ReportingScope,id:string){const r=await tx.reportDocument.findFirst({where:{id,...scope(s)},include:{events:{orderBy:{sequence:'asc'}},successor:{select:{id:true}}}});if(!r)throw new NotFoundException();return r;}
type RecordWithHistory=Awaited<ReturnType<typeof find>>;
function actions(s:ReportingScope,r:RecordWithHistory){return reportActions.filter(a=>s.can(reportPermissions[a])&&reportTransitions[a][0]===r.state&&(a==='submit'?r.authorId===s.actor:r.authorId!==s.actor));}
function metadata(r:ReportDocument){return {id:r.id,familyId:r.familyId,revision:r.revision,predecessorId:r.predecessorId,title:r.title,template:r.template,metric:r.metric,publicationVersion:r.publicationVersion,dimensions:r.dimensions,state:r.state,version:r.version,digest:r.digest,createdAt:r.createdAt};}
async function checked(r:ReportDocument,quality:Quality){const p=await quality(r);if(reportDigest(p)!==r.digest||reportDigest(r.payload as unknown as ReportPayload)!==r.digest)throw new ConflictException('Report content or source lineage changed');return p;}
export async function reportRegister(tx:Prisma.TransactionClient,s:ReportingScope){
 const rows=await tx.reportDocument.findMany({where:scope(s),orderBy:[{createdAt:'desc'},{id:'asc'}],take:101,select:{id:true,familyId:true,revision:true,predecessorId:true,title:true,template:true,metric:true,publicationVersion:true,dimensions:true,state:true,version:true,digest:true,createdAt:true}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.reports.list',target:s.rootId,detail:audit(s)}});
 return {items:rows.slice(0,100),canCreate:s.can('report:draft'),truncated:rows.length>100,synthetic:true};
}
export async function reportDetail(tx:Prisma.TransactionClient,s:ReportingScope,id:string,quality:Quality){
 const r=await find(tx,s,id);let payload:ReportPayload|null=null;
 try{payload=await checked(r,quality);}catch(e){if(!(e instanceof HttpException)||![400,403,404,409,503].includes(e.getStatus()))throw e;}
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.reports.read',target:id,detail:audit(s)}});
 return {...metadata(r),payload,actions:actions(s,r).filter(a=>payload||a==='reject'),canRevise:s.can('report:draft')&&r.authorId===s.actor&&!r.successor&&['REJECTED','PUBLISHED'].includes(r.state),canDownload:!!payload&&r.state==='PUBLISHED'&&s.can('report:export'),events:r.events.map(e=>({sequence:e.sequence,action:e.action,fromState:e.fromState,toState:e.toState,rationale:e.rationale,createdAt:e.createdAt})),synthetic:true};
}
export async function reportCreate(tx:Prisma.TransactionClient,s:ReportingScope,q:ReportCreate&ReportQuery,quality:Quality){
 if(!s.can('report:draft'))throw new NotFoundException();if(q.title.trim().length<5)throw new BadRequestException('Report title required');
 let familyId:string=randomUUID(),revision=1;
 if(q.predecessorId){const prev=await find(tx,s,q.predecessorId);if(prev.authorId!==s.actor||prev.successor||!['REJECTED','PUBLISHED'].includes(prev.state)||prev.metric!==q.metric||prev.template!==q.template)throw new ConflictException('Cannot revise this report');familyId=prev.familyId;revision=prev.revision+1;}
 const payload=await quality(q),digest=reportDigest(payload);
 if(q.predecessorId){const prev=await find(tx,s,q.predecessorId);if(prev.dimensions!==payload.dimensions)throw new ConflictException('Revision must preserve indicator dimensions');}
 const r=await tx.reportDocument.create({data:{...scope(s),familyId,revision,predecessorId:q.predecessorId,publicationVersion:q.publicationVersion,metric:q.metric,dimensions:payload.dimensions,title:q.title.trim(),template:q.template,authorId:s.actor,payload:payload as unknown as Prisma.InputJsonValue,digest}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.reports.create',target:r.id,detail:{...audit(s),revision,digest,publicationVersion:r.publicationVersion}}});
 return {id:r.id,state:r.state,version:r.version,synthetic:true};
}
export async function reportMutate(tx:Prisma.TransactionClient,s:ReportingScope,id:string,q:ReportMutation,quality:Quality){
 const r=await find(tx,s,id);if(r.version!==q.expectedVersion)throw new ConflictException('Stale report version');if(!actions(s,r).includes(q.action))throw new ForbiddenException('Decision not authorised');if(q.rationale.trim().length<5)throw new BadRequestException('Rationale required');if(q.action!=='reject')await checked(r,quality);
 const state=reportTransitions[q.action][1],version=r.version+1;
 const update=await tx.reportDocument.updateMany({where:{id,version:r.version,state:r.state},data:{state,version}});if(update.count!==1)throw new ConflictException('Concurrent decision');
 await tx.reportDocumentEvent.create({data:{documentId:id,sequence:version,actorId:s.actor,assignmentId:s.assignmentId,action:q.action,fromState:r.state,toState:state,rationale:q.rationale.trim()}});
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.reports.'+q.action,target:id,detail:{...audit(s),version,digest:r.digest}}});
 return {id,state,version,synthetic:true};
}
export async function reportDownload(tx:Prisma.TransactionClient,s:ReportingScope,id:string,format:ReportFormat,quality:Quality){
 if(!s.can('report:export'))throw new NotFoundException();
 const r=await find(tx,s,id);if(r.state!=='PUBLISHED')throw new ConflictException('Independent approval and publication required');
 const p=await checked(r,quality),bytes=renderReport(p,{id:r.id,title:r.title,revision:r.revision,digest:r.digest,template:r.template as Template},format);
 const sha256=createHash('sha256').update(bytes).digest('hex');
 await tx.auditEvent.create({data:{actor:s.actor,action:'workspace.reports.download',target:id,detail:{...audit(s),format,digest:r.digest,sha256}}});
 return {filename:'KEIC-SYNTHETIC-'+r.metric+'-r'+r.revision+'.'+format.toLowerCase(),format,base64:bytes.toString('base64'),sha256,synthetic:true};
}
