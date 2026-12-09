import {Controller,Get,Param,Query,Req,UseGuards,Injectable,ForbiddenException,NotFoundException,BadRequestException,ServiceUnavailableException,ParseUUIDPipe,Header} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Domain,Prisma,Tier} from '@prisma/client';
import {IsUUID,IsEnum,IsString,Length,IsOptional,IsInt,Min,Max} from 'class-validator';
import {Type} from 'class-transformer';
import {AuthGuard,ActorRequest} from './auth';
import {PrismaService} from './prisma.service';
import {GeographicIntelligenceService} from './geographic-intelligence';
import {IntelligenceService} from './intelligence';
import {metrics,metric} from './domain/analytics';
import {topology} from './domain/geographic';
class ReportQuery{
 @IsUUID() rootId:string;
 @IsUUID() periodId:string;
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
 @IsString() @Length(1,80) metric:string;
 @Type(()=>Number) @IsInt() @Min(1) @Max(2147483647) publicationVersion:number;
 @IsOptional() @IsString() @Length(2,2000) dimensions?:string;
}
const include={organisation:true,role:{include:{permissions:{include:{permission:true}}}},jurisdiction:{select:{id:true,code:true,name:true,tier:true}},institution:{select:{id:true,code:true,name:true}},entitlements:true,receivedDelegations:true} satisfies Prisma.RoleAssignmentInclude;
type Assignment=Prisma.RoleAssignmentGetPayload<{include:typeof include}>;
const permissions=(a:Assignment)=>a.role.permissions.map(p=>p.permission.code);
const rootOf=(a:Assignment)=>a.jurisdiction? a.jurisdiction : a.institution?{...a.institution,tier:'INSTITUTION' as const}:null;
const can=(a:Assignment,domain:Domain,purpose:string,permission:string)=>permissions(a).includes(permission)&&a.entitlements.some(e=>e.domain===domain&&e.purpose===purpose&&e.sensitivity==='INTERNAL')&&(a.organisation.code!=='TSC'||domain==='WORKFORCE');
const groupFor=(tier:Tier):Tier=>({NATIONAL:'COUNTY',REGION:'COUNTY',COUNTY:'SUBCOUNTY',SUBCOUNTY:'INSTITUTION',INSTITUTION:'INSTITUTION'} as const)[tier];
@Injectable()
export class WorkspaceService{
 constructor(private db:PrismaService,private geo:GeographicIntelligenceService,private intelligence:IntelligenceService){}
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
   const grants=a.entitlements.filter(e=>e.sensitivity==='INTERNAL'&&can(a,e.domain,e.purpose,read)).map(e=>({domain:e.domain,purpose:e.purpose,permissions:permissions(a)}));
   return grants.length?[{id:a.id,role:a.role.code,roleName:a.role.name,organisation:a.organisation.code,organisationName:a.organisation.name,root,grants,validUntil:a.validUntil}]:[];
  });
  const periods=contexts.length?await tx.academicPeriod.findMany({where:{code:{startsWith:'DEMO-'},startsAt:{lte:new Date()}},select:{id:true,code:true,year:true,term:true,startsAt:true,endsAt:true},orderBy:[{startsAt:'desc'},{id:'asc'}],take:100}):[];
  const publications=contexts.length?await tx.dataPublication.findMany({where:{synthetic:true},select:{version:true,createdAt:true},orderBy:{version:'desc'},take:50}):[];
  const allowed=new Set(contexts.flatMap(c=>c.grants.map(g=>g.domain)));
  await tx.auditEvent.create({data:{actor,action:'workspace.contexts.read',target:actor,detail:{count:contexts.length}}});
  return {actorId:actor,contexts,periods,publications,metrics:metrics.filter(m=>allowed.has(m.domain)),synthetic:true};
 });}
 async report(actor:string,assignmentId:string,q:ReportQuery){return this.run(actor,async tx=>{
  const a=(await this.assignments(tx,actor,assignmentId))[0];
  if(!a||!can(a,q.domain,q.purpose,a.institution?'indicator:read':'indicator:geographic:read')||metric(q.metric)?.domain!==q.domain)throw new NotFoundException();
  if(a.institution){
   if(q.rootId!==a.institution.id)throw new NotFoundException();
   const result=await this.intelligence.evaluate(actor,{institutionId:q.rootId,domain:q.domain,purpose:q.purpose,metric:q.metric,periodId:q.periodId,publicationVersion:q.publicationVersion,dimensions:q.dimensions},tx);
   return {kind:'INSTITUTION' as const,root:rootOf(a),total:result,synthetic:true};
  }
  const now=new Date(),period=await tx.academicPeriod.findUnique({where:{id:q.periodId}});
  if(!period?.code.startsWith('DEMO-'))throw new NotFoundException();
  const links=await tx.jurisdictionRelationship.findMany({where:{authorityScheme:a.authorityScheme,OR:[{validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},{validFrom:{lt:period.endsAt},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]}]},take:20001});
  if(links.length>20000)throw new ServiceUnavailableException('Topology limit');
  const current=topology(links.filter(l=>l.validFrom<=now&&(!l.validUntil||l.validUntil>now)));
  const historical=topology(links.filter(l=>l.validFrom<=period.startsAt&&(!l.validUntil||l.validUntil>=period.endsAt)));
  if(!current.descendants(a.jurisdictionId!).has(q.rootId)||!historical.descendants(a.jurisdictionId!).has(q.rootId))throw new NotFoundException();
  const root=await tx.jurisdiction.findUnique({where:{id:q.rootId}});
  if(!root?.code.startsWith('DEMO-')||root.tier==='INSTITUTION')throw new NotFoundException();
  const report=await this.geo.evaluate(actor,{...q,groupBy:groupFor(root.tier)},tx);
  await tx.auditEvent.create({data:{actor,action:'workspace.report.read',target:q.rootId,detail:{assignmentId,domain:q.domain,purpose:q.purpose}}});
  return {kind:'GEOGRAPHIC' as const,...report};
 });}
}
@ApiTags('workspace') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('workspace')
export class WorkspaceController{
 constructor(private service:WorkspaceService){}
 @Get('contexts') @Header('Cache-Control','no-store') bootstrap(@Req() r:ActorRequest){return this.service.bootstrap(r.actor);}
 @Get(':assignmentId/report') @Header('Cache-Control','no-store') report(@Req() r:ActorRequest,@Param('assignmentId',ParseUUIDPipe) id:string,@Query() q:ReportQuery){return this.service.report(r.actor,id,q);}
}
