import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Domain } from '@prisma/client';
import { IsEnum, IsString, IsOptional, IsUUID } from 'class-validator';
import { PrismaService } from './prisma.service';
import { AccessService, AuthGuard } from './auth';
class RegistryQuery {
 @IsEnum(Domain) domain:Domain;
 @IsString() purpose:string;
 @IsOptional() @IsUUID() parentId?:string;
}
@ApiTags('registry') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('registry')
export class RegistryController {
 constructor(private db:PrismaService,private access:AccessService){}
 @Get('jurisdictions') async jurisdictions(@Req() req:{actor:string},@Query() q:RegistryQuery){
   const ids=await this.access.scope(req.actor,q.domain,'registry:read',q.purpose);
   return this.db.jurisdiction.findMany({where:{id:{in:ids},...(q.parentId?{parentId:q.parentId}:{})},orderBy:{name:'asc'},take:500});
 }
 @Get('institutions') async institutions(@Req() req:{actor:string},@Query() q:RegistryQuery){
   const ids=await this.access.scope(req.actor,q.domain,'registry:read',q.purpose);
   return this.db.institution.findMany({where:{jurisdictionId:{in:ids,...(q.parentId?{equals:q.parentId}:{})}},orderBy:{id:'asc'},take:100});
 }
}
