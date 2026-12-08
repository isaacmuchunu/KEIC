import {Controller,Get,Query,Req,UseGuards,Injectable,NotFoundException,ServiceUnavailableException,ForbiddenException} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Domain,Prisma} from '@prisma/client';
import {IsUUID,IsEnum,IsString,Length,IsInt,Min,Max} from 'class-validator';
import {Type} from 'class-transformer';
import {AuthGuard,ActorRequest} from './auth';
import {RiskService} from './risk';
import {topology} from './domain/geographic';
class PriorityQuery{
 @IsUUID() rootId:string;
 @IsUUID() periodId:string;
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
 @Type(()=>Number) @IsInt() @Min(1) @Max(100) limit:number=25;
}
@Injectable()
export class RiskPriorityService{
 constructor(private risk:RiskService){}
 async read(actor:string,q:PriorityQuery,existingTx?:Prisma.TransactionClient){
  if(process.env.KEIC_SYNTHETIC_RISK!=='true'||process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES')throw new ForbiddenException('Synthetic risk only');
  const work=async(tx:Prisma.TransactionClient)=>{
   const now=new Date();
   const root=await tx.jurisdiction.findUnique({where:{id:q.rootId}}),period=await tx.academicPeriod.findUnique({where:{id:q.periodId}});
   if(!root?.code.startsWith('DEMO-')||!period?.code.startsWith('DEMO-')||period.startsAt>now)throw new NotFoundException();
   const assignments=await tx.roleAssignment.findMany({where:{principalId:actor,principal:{active:true},institutionId:null,jurisdictionId:{not:null},authorityScheme:'DEMO',revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],role:{permissions:{some:{permission:{code:'risk:case:geographic:read'}}}},entitlements:{some:{domain:q.domain,purpose:q.purpose,sensitivity:'INTERNAL'}}},include:{organisation:true,role:true,receivedDelegations:true}});
   const valid=assignments.filter(a=>a.organisation.code.startsWith('DEMO-')&&a.role.organisationId===a.organisationId&&!a.receivedDelegations.length);
   if(!valid.length)throw new NotFoundException();
   const links=await tx.jurisdictionRelationship.findMany({where:{authorityScheme:'DEMO',OR:[{validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},{validFrom:{lt:period.endsAt},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]}]},take:20001});
   if(links.length>20000)throw new ServiceUnavailableException('Topology limit');
   const current=topology(links.filter(l=>l.validFrom<=now&&(!l.validUntil||l.validUntil>now)));
   const historical=topology(links.filter(l=>l.validFrom<=period.startsAt&&(!l.validUntil||l.validUntil>=period.endsAt)));
   const same=(id:string)=>{let p:string|undefined=id;while(p){if(current.parents.get(p)!==historical.parents.get(p))return false;p=current.parents.get(p);}return true;};
   if(!same(root.id)||!valid.some(a=>same(a.jurisdictionId!)&&current.descendants(a.jurisdictionId!).has(root.id)&&historical.descendants(a.jurisdictionId!).has(root.id)))throw new NotFoundException();
   const descendants=current.descendants(root.id);
   if([...descendants].some(id=>!same(id))||historical.descendants(root.id).size!==descendants.size||links.some(l=>l.validFrom<period.endsAt&&(!l.validUntil||l.validUntil>period.startsAt)&&(descendants.has(l.childId)||descendants.has(l.parentId))&&(l.validFrom>period.startsAt||(l.validUntil&&l.validUntil<period.endsAt))))throw new ServiceUnavailableException('Changing geography');
   const candidates=await tx.riskCase.findMany({where:{periodId:period.id,jurisdictionId:{in:[...descendants]},institutionId:{not:null},rule:{domain:q.domain,purpose:q.purpose,code:{startsWith:'DEMO-RISK-'}}},include:{rule:true,institution:{select:{id:true,code:true,name:true}}},take:5001});
   if(candidates.length>5000)throw new ServiceUnavailableException('Case limit');
   const ids=[...new Set(candidates.map(c=>c.institutionId!))];
   const members=await tx.institutionJurisdictionMembership.findMany({where:{institutionId:{in:ids},authorityScheme:'DEMO',validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]},take:20001});
   if(members.length>20000)throw new ServiceUnavailableException('Membership limit');
   const eligible=candidates.filter(c=>{const m=members.filter(m=>m.institutionId===c.institutionId);return c.institution?.code.startsWith('DEMO-')&&c.rule.scopeKey==='INSTITUTION:'+c.institutionId&&m.length===1&&m[0].jurisdictionId===c.jurisdictionId&&m[0].validFrom<=period.startsAt&&(!m[0].validUntil||m[0].validUntil>now&&m[0].validUntil>=period.endsAt);});
   const active=eligible.filter(c=>!['CLOSED','DISMISSED','RESOLVED'].includes(c.state));
   const severity={CRITICAL:4,HIGH:3,MEDIUM:2,LOW:1};
   const overdue=(c:typeof active[number])=>!!c.reviewDueAt&&c.reviewDueAt<=now;
   active.sort((a,b)=>severity[b.severity]-severity[a.severity]||Number(overdue(b))-Number(overdue(a))||b.escalationLevel-a.escalationLevel||+a.openedAt-+b.openedAt||a.id.localeCompare(b.id));
   const items=active.slice(0,q.limit).map(c=>({id:c.id,institution:c.institution,jurisdictionId:c.jurisdictionId,rule:c.rule.name,severity:c.severity,state:c.state,assigned:!!c.ownerId,overdue:overdue(c),reviewDueAt:c.reviewDueAt,escalationLevel:c.escalationLevel,openedAt:c.openedAt,version:c.version}));
   const verified=eligible.filter(c=>['VERIFIED','RESOLVED','CLOSED'].includes(c.state)).length,dismissed=eligible.filter(c=>c.state==='DISMISSED').length;
   await tx.auditEvent.create({data:{actor,action:'risk.priority.read',target:root.id,detail:{domain:q.domain,purpose:q.purpose,periodId:q.periodId,count:items.length}}});
   return {status:'AVAILABLE',asOf:now.toISOString(),scope:'CURRENT_CASE_STATE_NOT_HISTORICAL_SNAPSHOT',synthetic:true,activeCount:active.length,overdueCount:active.filter(overdue).length,withheldScopeCount:candidates.length-eligible.length,feedback:{verifiedOrResolved:verified,dismissed,unreviewedOrReopened:eligible.length-verified-dismissed,interpretation:'CASE_DISPOSITIONS_NOT_MODEL_ACCURACY'},items};
  };
  return existingTx?work(existingTx):this.risk.run(actor,work);
 }
}
@ApiTags('risk-priority') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('risk')
export class RiskPriorityController{
 constructor(private service:RiskPriorityService){}
 @Get('priority') read(@Req() r:ActorRequest,@Query() q:PriorityQuery){return this.service.read(r.actor,q);}
}
