import {Controller,Post,Body,Req,UseGuards,ForbiddenException,BadRequestException,ConflictException} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {Domain,Sensitivity,Level,Prisma} from '@prisma/client';
import {IsUUID,IsEnum,IsString,Length,IsISO8601,IsOptional,Matches,IsInt,Min,Max,IsArray,ArrayNotEmpty,ArrayUnique} from 'class-validator';
import {AuthGuard,ActorRequest} from './auth';
import {PrismaService} from './prisma.service';
class Scope { @IsEnum(Domain) domain:Domain; @IsString() @Length(1,80) purpose:string; }
class GrantRequest extends Scope {
 @IsUUID() administratorAssignmentId:string;
 @IsUUID() principalId:string;
 @IsUUID() roleId:string;
 @IsUUID() @IsOptional() institutionId?:string;
 @IsUUID() @IsOptional() jurisdictionId?:string;
 @IsEnum(Sensitivity) sensitivity:Sensitivity;
 @IsISO8601() expiresAt:string;
}
class RevokeRequest extends Scope {@IsUUID() administratorAssignmentId:string;@IsUUID() assignmentId:string;}
class SchoolRequest extends Scope {
 @IsUUID() administratorAssignmentId:string;
 @IsUUID() jurisdictionId:string;
 @Matches(/^DEMO-[A-Z0-9-]{1,50}$/) code:string;
 @IsString() @Length(1,120) name:string;
 @IsArray() @ArrayNotEmpty() @ArrayUnique() @IsEnum(Level,{each:true}) levels:Level[];
}
class SourceRequest extends Scope {
 @IsUUID() administratorAssignmentId:string;
 @Matches(/^DEMO-[A-Z0-9-]{1,50}$/) code:string;
 @IsString() @Length(1,100) name:string;
 @IsEnum(Sensitivity) sensitivity:Sensitivity;
 @IsInt() @Min(1) @Max(8760) refreshHours:number;
}
@ApiTags('administration') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('admin')
export class AdminController {
 constructor(private db:PrismaService){}
 private async admin(tx:Prisma.TransactionClient,actor:string,id:string,q:Scope,permission:string){
 if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true')throw new ForbiddenException('Administration restricted to synthetic environment');
 const now=new Date();
 const a=await tx.roleAssignment.findFirst({where:{id,principalId:actor,principal:{active:true},revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],role:{permissions:{some:{permission:{code:permission}}}},entitlements:{some:{domain:q.domain,purpose:q.purpose,sensitivity:'INTERNAL'}}},include:{organisation:true,role:{include:{permissions:true}},entitlements:true,receivedDelegations:true}});
 if(!a||a.role.organisationId!==a.organisationId||a.receivedDelegations.length||!a.organisation.code.startsWith('DEMO-')||!a.jurisdictionId||a.institutionId||a.authorityScheme!=='DEMO'||(['TSC','DEMO-TSC'].includes(a.organisation.code)&&q.domain!=='WORKFORCE'))throw new ForbiddenException();
 return a;
 }
 private async descendants(tx:Prisma.TransactionClient,root:string,scheme:string){
 const now=new Date();const links=await tx.jurisdictionRelationship.findMany({where:{authorityScheme:scheme,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]}});
 const seen=new Set<string>(),queue=[root];while(queue.length){const id=queue.pop()!;if(seen.has(id))continue;seen.add(id);for(const l of links)if(l.parentId===id)queue.push(l.childId);}return [...seen];
 }
 @Post('assignments') grant(@Req() r:ActorRequest,@Body() d:GrantRequest){
 return this.db.$transaction(async tx=>{
 const a=await this.admin(tx,r.actor,d.administratorAssignmentId,d,'admin:assign');
 if(d.principalId===r.actor||Boolean(d.institutionId)===Boolean(d.jurisdictionId)||!await tx.principal.findFirst({where:{id:d.principalId,active:true}}))throw new ForbiddenException();
 const expiry=new Date(d.expiresAt),now=new Date();if(expiry<=now||expiry.getTime()>now.getTime()+90*86400000||(a.validUntil&&expiry>a.validUntil))throw new BadRequestException('Invalid expiry');
 const role=await tx.accessRole.findUnique({where:{id:d.roleId},include:{permissions:{include:{permission:true}}}});
 if(!role||role.organisationId!==a.organisationId||!role.permissions.length||role.permissions.some(p=>p.permission.code.startsWith('admin:')||!a.role.permissions.some(ap=>ap.permissionId===p.permissionId)))throw new ForbiddenException();
 if(!a.entitlements.some(e=>e.domain===d.domain&&e.purpose===d.purpose&&e.sensitivity===d.sensitivity))throw new ForbiddenException();
 const ids=await this.descendants(tx,a.jurisdictionId!,a.authorityScheme);
 if(d.jurisdictionId&&(!ids.includes(d.jurisdictionId)||!await tx.jurisdiction.findFirst({where:{id:d.jurisdictionId,code:{startsWith:'DEMO-'}}})))throw new ForbiddenException();
 if(d.institutionId&&!await tx.institutionJurisdictionMembership.findFirst({where:{institutionId:d.institutionId,institution:{code:{startsWith:'DEMO-'}},jurisdictionId:{in:ids},authorityScheme:a.authorityScheme,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]}}))throw new ForbiddenException();
 const result=await tx.roleAssignment.create({data:{principalId:d.principalId,organisationId:a.organisationId,roleId:d.roleId,jurisdictionId:d.jurisdictionId,institutionId:d.institutionId,authorityScheme:a.authorityScheme,validFrom:now,validUntil:expiry,grantedBy:r.actor,entitlements:{create:{domain:d.domain,purpose:d.purpose,sensitivity:d.sensitivity}}}});
 await tx.auditEvent.create({data:{actor:r.actor,action:'admin.assignment.create',target:result.id,detail:{administratorAssignmentId:a.id}}});return result;
 },{isolationLevel:'Serializable'});
 }
 @Post('assignments/revoke') revoke(@Req() r:ActorRequest,@Body() d:RevokeRequest){
 return this.db.$transaction(async tx=>{const a=await this.admin(tx,r.actor,d.administratorAssignmentId,d,'admin:assign');const ids=await this.descendants(tx,a.jurisdictionId!,a.authorityScheme),now=new Date();const target=await tx.roleAssignment.findFirst({where:{id:d.assignmentId,organisationId:a.organisationId,authorityScheme:a.authorityScheme,grantedBy:r.actor,revokedAt:null,entitlements:{some:{domain:d.domain,purpose:d.purpose,sensitivity:'INTERNAL'},every:{domain:d.domain,purpose:d.purpose,sensitivity:'INTERNAL'}}}});if(!target||target.id===a.id||target.principalId===r.actor||!(target.jurisdictionId&&!target.institutionId&&ids.includes(target.jurisdictionId)||target.institutionId&&!target.jurisdictionId&&await tx.institutionJurisdictionMembership.findFirst({where:{institutionId:target.institutionId,jurisdictionId:{in:ids},authorityScheme:a.authorityScheme,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]}})))throw new ForbiddenException();const changed=await tx.roleAssignment.updateMany({where:{id:target.id,revokedAt:null},data:{revokedAt:now}});if(changed.count!==1)throw new ForbiddenException();await tx.auditEvent.create({data:{actor:r.actor,action:'admin.assignment.revoke',target:d.assignmentId,detail:{}}});return {revoked:true};},{isolationLevel:'Serializable'});
 }
 @Post('institutions') school(@Req() r:ActorRequest,@Body() d:SchoolRequest){
 return this.db.$transaction(async tx=>{const a=await this.admin(tx,r.actor,d.administratorAssignmentId,d,'admin:registry');const ids=await this.descendants(tx,a.jurisdictionId!,a.authorityScheme);if(!ids.includes(d.jurisdictionId))throw new ForbiddenException();const now=new Date();const j=await tx.jurisdiction.findUnique({where:{id:d.jurisdictionId}});if(j?.tier!=='SUBCOUNTY'||!j.code.startsWith('DEMO-'))throw new BadRequestException('Subcounty required');const item=await tx.institution.create({data:{code:d.code,name:d.name,jurisdictionId:d.jurisdictionId,level:d.levels[0],offeredLevels:{create:d.levels.map(level=>({level,validFrom:now}))},memberships:{create:{jurisdictionId:d.jurisdictionId,authorityScheme:a.authorityScheme,sourceRef:'synthetic admin',validFrom:now}}}});await tx.auditEvent.create({data:{actor:r.actor,action:'admin.institution.create',target:item.id,detail:{}}});return item;},{isolationLevel:'Serializable'});
 }
 @Post('sources') source(@Req() r:ActorRequest,@Body() d:SourceRequest){
 return this.db.$transaction(async tx=>{const a=await this.admin(tx,r.actor,d.administratorAssignmentId,d,'admin:source');const j=await tx.jurisdiction.findUnique({where:{id:a.jurisdictionId!}});if(j?.tier!=='NATIONAL'||!j.code.startsWith('DEMO-')||!a.entitlements.some(e=>e.domain===d.domain&&e.purpose===d.purpose&&e.sensitivity===d.sensitivity))throw new ForbiddenException();const item=await tx.dataSource.create({data:{code:d.code,name:d.name,ownerRef:a.organisationId,sensitivity:d.sensitivity,allowedPurposes:[d.purpose],domains:[d.domain],usageTerms:'Synthetic only',refreshHours:d.refreshHours,enabled:false}});await tx.auditEvent.create({data:{actor:r.actor,action:'admin.source.create',target:item.id,detail:{}}});return item;},{isolationLevel:'Serializable'});
 }
}
