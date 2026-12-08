import {Controller,Get,Query,Req,UseGuards,Param,ParseUUIDPipe,NotFoundException} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {Domain,Sensitivity} from '@prisma/client';
import {IsEnum,IsString,Length,IsOptional,IsUUID,IsInt,Min,Max} from 'class-validator';
import {Type} from 'class-transformer';
import {AccessService,ActorRequest,AuthGuard} from './auth';
import {PrismaService} from './prisma.service';
export class ReferenceQuery {
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
 @IsOptional() @IsUUID() cursor?:string;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(100) limit=50;
}
function page<T extends {id:string}>(items:T[],limit:number){return {items:items.slice(0,limit),nextCursor:items.length>limit?items[limit-1].id:null};}
@ApiTags('academic') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('academic')
export class AcademicController {
 constructor(private db:PrismaService,private access:AccessService){}
 @Get('curricula') async curricula(@Req() r:ActorRequest,@Query() q:ReferenceQuery){
 await this.access.resolve(r.actor,q.domain,'academic:read',q.purpose);
 const items=await this.db.curriculumVersion.findMany({where:{...(q.cursor?{id:{gt:q.cursor}}:{})},select:{id:true,code:true,name:true,sourceRef:true,validFrom:true,validUntil:true},orderBy:{id:'asc'},take:q.limit+1});
 await this.access.audit(r.actor,'academic.read','curricula',{purpose:q.purpose,domain:q.domain});return page(items,q.limit);
 }
 @Get('periods') async periods(@Req() r:ActorRequest,@Query() q:ReferenceQuery){
 await this.access.resolve(r.actor,q.domain,'academic:read',q.purpose);
 const items=await this.db.academicPeriod.findMany({where:{...(q.cursor?{id:{gt:q.cursor}}:{})},orderBy:{id:'asc'},take:q.limit+1});
 await this.access.audit(r.actor,'academic.read','periods',{purpose:q.purpose,domain:q.domain});return page(items,q.limit);
 }
 @Get('curricula/:id/grades') async grades(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:ReferenceQuery){
 await this.access.resolve(r.actor,q.domain,'academic:read',q.purpose);
 const items=await this.db.gradeReference.findMany({where:{curriculumId:id,...(q.cursor?{id:{gt:q.cursor}}:{})},orderBy:{id:'asc'},take:q.limit+1});
 await this.access.audit(r.actor,'academic.read',id,{purpose:q.purpose,domain:q.domain});return page(items,q.limit);
 }
 @Get('curricula/:id/learning-areas') async areas(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:ReferenceQuery){
 await this.access.resolve(r.actor,q.domain,'academic:read',q.purpose);
 const items=await this.db.learningAreaReference.findMany({where:{curriculumId:id,...(q.cursor?{id:{gt:q.cursor}}:{})},orderBy:{id:'asc'},take:q.limit+1});
 await this.access.audit(r.actor,'academic.read',id,{purpose:q.purpose,domain:q.domain});return page(items,q.limit);
 }
 @Get('curricula/:id/pathways') async pathways(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:ReferenceQuery){
 await this.access.resolve(r.actor,q.domain,'academic:read',q.purpose);
 const items=await this.db.seniorPathwayReference.findMany({where:{curriculumId:id,...(q.cursor?{id:{gt:q.cursor}}:{})},orderBy:{id:'asc'},take:q.limit+1});
 await this.access.audit(r.actor,'academic.read',id,{purpose:q.purpose,domain:q.domain});return page(items,q.limit);
 }
}
@ApiTags('sources') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('data-sources')
export class SourceController {
 constructor(private db:PrismaService,private access:AccessService){}
 @Get() async sources(@Req() r:ActorRequest,@Query() q:ReferenceQuery){
 // Catalogue access requires the exact dataset sensitivity plus a matching purpose.
 const allowed:Sensitivity[]=[];
 for(const sensitivity of Object.values(Sensitivity)){
  try {await this.access.resolve(r.actor,q.domain,'source:read',q.purpose,sensitivity);allowed.push(sensitivity);}
  catch(e){if((e as {getStatus?:()=>number}).getStatus?.()!==403)throw e;}
 }
 const items=await this.db.dataSource.findMany({where:{sensitivity:{in:allowed},allowedPurposes:{has:q.purpose},domains:{has:q.domain},...(q.cursor?{id:{gt:q.cursor}}:{})},select:{id:true,code:true,name:true,sensitivity:true,refreshHours:true,enabled:true,domains:true},orderBy:{id:'asc'},take:q.limit+1});
 await this.access.audit(r.actor,'source.read','catalogue',{purpose:q.purpose,domain:q.domain});return page(items,q.limit);
 }
 @Get(':id/contracts') async contracts(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:ReferenceQuery){
 const source=await this.db.dataSource.findUnique({where:{id}});
 if(!source||!source.allowedPurposes.includes(q.purpose)||!source.domains.includes(q.domain))throw new NotFoundException();
 await this.access.resolve(r.actor,q.domain,'source:read',q.purpose,source.sensitivity);
 const items=await this.db.sourceContract.findMany({where:{sourceId:id,...(q.cursor?{id:{gt:q.cursor}}:{})},select:{id:true,version:true,validFrom:true,validUntil:true,approvedBy:true},orderBy:{id:'asc'},take:q.limit+1});
 await this.access.audit(r.actor,'source.contract.read',id,{purpose:q.purpose,domain:q.domain});return page(items,q.limit);
 }
}
