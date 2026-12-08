import {Controller,Get,Query,Req,UseGuards,Param,NotFoundException,ForbiddenException,ParseUUIDPipe} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {Domain} from '@prisma/client';
import {IsEnum,IsString,IsOptional,IsUUID,IsInt,Min,Max,Length} from 'class-validator';
import {Type} from 'class-transformer';
import {PrismaService} from './prisma.service';
import {AccessService,AuthGuard,ActorRequest} from './auth';
export class ScopedQuery {
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
 @IsOptional() @IsUUID() parentId?:string;
 @IsOptional() @IsUUID() cursor?:string;
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(100) limit=50;
}
function page<T extends {id:string}>(rows:T[],limit:number){return {items:rows.slice(0,limit),nextCursor:rows.length>limit?rows[limit-1].id:null};}
@ApiTags('registry') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('registry')
export class RegistryController {
 constructor(private db:PrismaService,private access:AccessService){}
 @Get('jurisdictions') async jurisdictions(@Req() req:ActorRequest,@Query() q:ScopedQuery){
 const scope=await this.access.resolve(req.actor,q.domain,'registry:read',q.purpose);
 let ids=scope.jurisdictionIds;
 if(q.parentId){
 if(!ids.includes(q.parentId))throw new ForbiddenException();
 const links=await this.db.jurisdictionRelationship.findMany({where:{parentId:q.parentId,validFrom:{lte:new Date()},OR:[{validUntil:null},{validUntil:{gt:new Date()}}]},select:{childId:true,authorityScheme:true}});
 ids=links.filter(l=>scope.scopes.some(s=>s.scheme===l.authorityScheme&&s.ids.includes(l.childId)&&s.ids.includes(q.parentId!))).map(l=>l.childId);
 }
 const rows=await this.db.jurisdiction.findMany({where:{id:{in:ids,...(q.cursor?{gt:q.cursor}:{})}},select:{id:true,code:true,name:true,tier:true},orderBy:{id:'asc'},take:q.limit+1});
 await this.access.audit(req.actor,'registry.read','jurisdictions',{purpose:q.purpose,domain:q.domain});return page(rows,q.limit);
 }
 @Get('institutions') async institutions(@Req() req:ActorRequest,@Query() q:ScopedQuery){
 const scope=await this.access.resolve(req.actor,q.domain,'registry:read',q.purpose);
 let ids=scope.institutionIds;
 if(q.parentId){
 if(!scope.jurisdictionIds.includes(q.parentId))throw new ForbiddenException();
 const eligible=new Set<string>();
 for(const s of scope.scopes.filter(s=>s.ids.includes(q.parentId!))){
 const descendants=await this.access.descendants(q.parentId!,s.scheme,new Date());
 const members=await this.db.institutionJurisdictionMembership.findMany({where:{authorityScheme:s.scheme,jurisdictionId:{in:descendants.filter(id=>s.ids.includes(id))},validFrom:{lte:new Date()},OR:[{validUntil:null},{validUntil:{gt:new Date()}}]},select:{institutionId:true}});
 members.forEach(m=>eligible.add(m.institutionId));
 }
 ids=ids.filter(id=>eligible.has(id));
 }
 const rows=await this.db.institution.findMany({where:{id:{in:ids,...(q.cursor?{gt:q.cursor}:{})}},select:{id:true,code:true,name:true,offeredLevels:{where:{validFrom:{lte:new Date()},OR:[{validUntil:null},{validUntil:{gt:new Date()}}]},select:{level:true}}},orderBy:{id:'asc'},take:q.limit+1});
 await this.access.audit(req.actor,'registry.read','institutions',{purpose:q.purpose,domain:q.domain});return page(rows,q.limit);
 }
 @Get('institutions/:id') async institution(@Req() req:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:ScopedQuery){
 const scope=await this.access.resolve(req.actor,q.domain,'registry:read',q.purpose);
 if(!scope.institutionIds.includes(id))throw new NotFoundException();
 const row=await this.db.institution.findUniqueOrThrow({where:{id},select:{id:true,code:true,name:true,offeredLevels:{where:{validFrom:{lte:new Date()},OR:[{validUntil:null},{validUntil:{gt:new Date()}}]},select:{level:true}}}});
 await this.access.audit(req.actor,'registry.read',id,{purpose:q.purpose,domain:q.domain});return row;
 }
 @Get('jurisdictions/:id/boundaries') async boundaries(@Req() req:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:ScopedQuery){
 const scope=await this.access.resolve(req.actor,q.domain,'registry:read',q.purpose);
 if(!scope.jurisdictionIds.includes(id))throw new NotFoundException();
 const row=await this.db.jurisdictionGeometryVersion.findFirst({where:{jurisdictionId:id,status:{not:'REJECTED'},validFrom:{lte:new Date()},OR:[{validUntil:null},{validUntil:{gt:new Date()}}]},orderBy:{version:'desc'}});
 await this.access.audit(req.actor,'registry.boundary.read',id,{purpose:q.purpose,domain:q.domain});return {geometry:row?.geojson??null,status:row?.status??'MISSING',proxy:row?.proxy??null,version:row?.version??null,sourceRef:row?.sourceRef??null};
 }
}
