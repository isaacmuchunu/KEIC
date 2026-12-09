import {Controller,Get,UseGuards,ServiceUnavailableException,Query,Req,Injectable,ForbiddenException,NotFoundException,BadRequestException} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Domain,Prisma} from '@prisma/client';
import {IsUUID,IsEnum,IsString,Length,IsInt,Min,IsOptional,Max} from 'class-validator';
import {Type} from 'class-transformer';
import {AuthGuard,AccessService,ActorRequest} from './auth';
import {PrismaService} from './prisma.service';
import {AnalyticalFact,Filters,calculate,metric,metrics,validateFilters} from './domain/analytics';
class MetricQuery{
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
 @IsUUID() institutionId:string;
 @IsUUID() periodId:string;
 @IsInt() @Min(1) @Max(2147483647) @Type(()=>Number) publicationVersion:number;
 @IsString() @Length(1,80) metric:string;
 @IsOptional() @IsString() @Length(2,2000) dimensions?:string;
}
export const factInclude={enrolment:true,attendance:true,transition:true,workforce:true,competency:true,facility:true,ict:true,connectivity:true,pathway:true,inclusion:true,inclusionAccess:true,inclusionDevice:true,inclusionStaff:true,snapshot:{include:{batch:{include:{source:true}}}}} satisfies Prisma.FactRevisionInclude;
type Fact=Prisma.FactRevisionGetPayload<{include:typeof factInclude}>;
export function toFact(f:Fact):AnalyticalFact{
 const variants=[['ENROLMENT',f.enrolment],['ATTENDANCE',f.attendance],['TRANSITION',f.transition],['WORKFORCE',f.workforce],['COMPETENCY',f.competency],['FACILITY',f.facility],['ICT_ASSET',f.ict],['CONNECTIVITY',f.connectivity],['PATHWAY',f.pathway],['INCLUSION',f.inclusion],['INCLUSION_ACCESS',f.inclusionAccess],['INCLUSION_DEVICE',f.inclusionDevice],['INCLUSION_STAFF',f.inclusionStaff]] as const;
 const present=variants.filter(v=>v[1]!==null);
 if(present.length!==1)throw new ServiceUnavailableException('Fact subtype integrity error');
 const [kind,payload]=present[0];
 const {factId,...values}=payload!;
 return {id:f.id,logicalKey:f.logicalKey,institutionId:f.institutionId,kind,observedAt:f.snapshot.observedAt,payload:values};
}
@Injectable()
export class IntelligenceService{
 constructor(private db:PrismaService,private access:AccessService){}
 async evaluate(actor:string,q:MetricQuery,existingTx?:Prisma.TransactionClient){
  if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.KEIC_SYNTHETIC_PUBLICATION!=='true')throw new ForbiddenException('Synthetic analytics restricted to disposable environment');
  const m=metric(q.metric);if(!m||m.domain!==q.domain)throw new NotFoundException();
  let filters:Filters={};
  try{if(q.dimensions){const parsed:unknown=JSON.parse(q.dimensions);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error();filters=parsed as Filters;}validateFilters(m,filters);}catch{throw new BadRequestException('Invalid or missing required metric dimensions');}
  const work=async(tx:Prisma.TransactionClient)=>{
   await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;
   // Historical geographic rights are not yet approved; require a direct active institution assignment.
   const now=new Date();
   const assignments=await tx.roleAssignment.findMany({where:{principalId:actor,principal:{active:true},institutionId:q.institutionId,jurisdictionId:null,revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],role:{permissions:{some:{permission:{code:'indicator:read'}}}},entitlements:{some:{domain:q.domain,purpose:q.purpose,sensitivity:'INTERNAL'}}},include:{organisation:true,role:true,receivedDelegations:true}});
   if(!assignments.some(a=>a.role.organisationId===a.organisationId&&!a.receivedDelegations.length&&a.organisation.code.startsWith('DEMO-')))throw new NotFoundException();
   const scope=await this.access.resolve(actor,q.domain,'indicator:read',q.purpose,'INTERNAL',tx);
   if(!scope.institutionIds.includes(q.institutionId))throw new NotFoundException();
   const school=await tx.institution.findUnique({where:{id:q.institutionId}});
   const period=await tx.academicPeriod.findUnique({where:{id:q.periodId}});
   if(!school?.code.startsWith('DEMO-')||!period?.code.startsWith('DEMO-'))throw new NotFoundException();
   const publication=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}});
   if(!publication?.synthetic)throw new NotFoundException();
   const entries=await tx.publicationEntry.findMany({where:{publicationId:publication.id,fact:{institutionId:q.institutionId,periodId:q.periodId,domain:q.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:q.domain}}}}}},include:{fact:{include:factInclude}},take:10001});
   if(entries.length>10000)throw new ServiceUnavailableException('Analytical query exceeds prototype limit');
   if(entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')))throw new ServiceUnavailableException('Non-synthetic source');
   const facts=entries.map(e=>toFact(e.fact));
   let result;try{result=calculate(m,facts,[q.institutionId],filters,{minimumCoverage:0,minimumCohort:null});}catch{throw new ServiceUnavailableException('Analytical integrity check failed');}
   await tx.auditEvent.create({data:{actor,action:'indicator.evaluated',target:q.institutionId,detail:{metric:m.code,metricVersion:m.version,publicationVersion:q.publicationVersion,periodId:q.periodId,purpose:q.purpose,status:result.status}}});
   return {...result,publicationVersion:publication.version,publicationId:publication.id,periodId:q.periodId,institutionId:q.institutionId,dimensions:filters,definitionStatus:'DRAFT_SYNTHETIC',evaluationMode:'EXACT_PUBLICATION_ON_DEMAND',synthetic:true,computedAt:new Date().toISOString()};
  };
  return existingTx?work(existingTx):this.db.$transaction(work,{isolationLevel:'RepeatableRead',timeout:30000});
 }
}
@ApiTags('intelligence') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('intelligence')
export class IntelligenceController{
 constructor(private service:IntelligenceService){}
 @Get('overview') overview(){throw new ServiceUnavailableException('Geographic and dashboard aggregation scheduled for E09');}
 @Get('metrics') catalogue(){return {status:'DRAFT_SYNTHETIC',metrics};}
 @Get('evaluate') evaluate(@Req() r:ActorRequest,@Query() q:MetricQuery){return this.service.evaluate(r.actor,q);}
}
