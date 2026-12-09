import {Controller,Get,Req,UseGuards} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {AuthGuard,ActorRequest} from './auth';
import {PrismaService} from './prisma.service';
@ApiTags('identity') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('auth')
export class IdentityController {
 constructor(private db:PrismaService){}
 @Get('me') async me(@Req() req:ActorRequest){
  return this.db.principal.findUniqueOrThrow({where:{id:req.actor},select:{id:true,active:true}});
 }
 @Get('entitlements') async entitlements(@Req() req:ActorRequest){
  const now=new Date();
  const rows=await this.db.roleAssignment.findMany({where:{principalId:req.actor,revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},include:{role:{include:{permissions:{include:{permission:true}}}},organisation:true,entitlements:true,receivedDelegations:true}});
  return rows.filter(r=>r.role.organisationId===r.organisationId&&!r.receivedDelegations.length).map(r=>({id:r.id,role:r.role.code,organisation:r.organisation.code,jurisdictionId:r.jurisdictionId,institutionId:r.institutionId,authorityScheme:r.authorityScheme,validUntil:r.validUntil,permissions:r.role.permissions.map(p=>p.permission.code),entitlements:r.entitlements.filter(e=>!['TSC','DEMO-TSC'].includes(r.organisation.code)||e.domain==='WORKFORCE')}));
 }
}
