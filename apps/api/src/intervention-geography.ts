import {Controller,Get,Query,Req,UseGuards,Injectable,NotFoundException,ServiceUnavailableException,BadRequestException,ForbiddenException} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Prisma,Domain,Tier} from '@prisma/client';
import {IsUUID,IsEnum,IsString,Length,IsIn} from 'class-validator';
import {AuthGuard,ActorRequest} from './auth';
import {RiskService} from './risk';
import {topology,partition} from './domain/geographic';
class Scope{
 @IsUUID() rootId:string;
 @IsUUID() periodId:string;
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
 @IsIn(['REGION','COUNTY','SUBCOUNTY','INSTITUTION']) groupBy:Tier;
}
const tierOrder:Record<Tier,number>={NATIONAL:0,REGION:1,COUNTY:2,SUBCOUNTY:3,INSTITUTION:4};
@Injectable()
export class InterventionGeographyService{
 constructor(private risk:RiskService){}
 async read(actor:string,q:Scope,existingTx?:Prisma.TransactionClient){
  if(process.env.KEIC_SYNTHETIC_RISK!=='true')throw new ForbiddenException('Synthetic risk only');
  const work=async(tx:Prisma.TransactionClient)=>{
  const now=new Date(),root=await tx.jurisdiction.findUnique({where:{id:q.rootId}}),p=await tx.academicPeriod.findUnique({where:{id:q.periodId}});
  if(!root?.code.startsWith('DEMO-')||!p?.code.startsWith('DEMO-')||p.startsAt>now)throw new NotFoundException();
  if(!Object.hasOwn(tierOrder,q.groupBy)||tierOrder[q.groupBy]<=tierOrder[root.tier])throw new BadRequestException('Invalid geographic group');
  const assignments=await tx.roleAssignment.findMany({where:{principalId:actor,principal:{active:true},institutionId:null,jurisdictionId:{not:null},authorityScheme:'DEMO',revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],role:{permissions:{some:{permission:{code:'intervention:geographic:read'}}}},entitlements:{some:{domain:q.domain,purpose:q.purpose,sensitivity:'INTERNAL'}}},include:{organisation:true,role:true,receivedDelegations:true}});
  const valid=assignments.filter(a=>a.organisation.code.startsWith('DEMO-')&&a.role.organisationId===a.organisationId&&!a.receivedDelegations.length);
  if(!valid.length)throw new NotFoundException();
  const links=await tx.jurisdictionRelationship.findMany({where:{authorityScheme:'DEMO',OR:[{validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},{validFrom:{lt:p.endsAt},OR:[{validUntil:null},{validUntil:{gt:p.startsAt}}]}]},take:20001});
  if(links.length>20000)throw new ServiceUnavailableException('Topology limit');
  const current=topology(links.filter(l=>l.validFrom<=now&&(!l.validUntil||l.validUntil>now)));
  const stable=links.filter(l=>l.validFrom<=p.startsAt&&(!l.validUntil||l.validUntil>=p.endsAt));
  const historic=topology(stable);
  const same=(id:string)=>{let x:string|undefined=id;while(x){if(current.parents.get(x)!==historic.parents.get(x))return false;x=current.parents.get(x);}return true;};
  if(!same(root.id)||!valid.some(a=>same(a.jurisdictionId!)&&current.descendants(a.jurisdictionId!).has(root.id)&&historic.descendants(a.jurisdictionId!).has(root.id)))throw new NotFoundException();
  const ids=current.descendants(root.id);
  if(historic.descendants(root.id).size!==ids.size||[...ids].some(id=>!same(id))||links.some(l=>l.validFrom<p.endsAt&&(!l.validUntil||l.validUntil>p.startsAt)&&(ids.has(l.parentId)||ids.has(l.childId))&&!stable.some(s=>s.id===l.id)))throw new ServiceUnavailableException('Changing geography');
  const members=await tx.institutionJurisdictionMembership.findMany({where:{authorityScheme:'DEMO',jurisdictionId:{in:[...ids]},OR:[{validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},{validFrom:{lt:p.endsAt},OR:[{validUntil:null},{validUntil:{gt:p.startsAt}}]}]},take:20001});
  if(members.length>20000)throw new ServiceUnavailableException('Membership limit');
  const cur=members.filter(m=>m.validFrom<=now&&(!m.validUntil||m.validUntil>now));
  const hist=members.filter(m=>m.validFrom<p.endsAt&&(!m.validUntil||m.validUntil>p.startsAt));
  if(cur.length!==hist.length||hist.some(m=>m.validFrom>p.startsAt||(m.validUntil&&m.validUntil<p.endsAt)||!cur.some(c=>c.id===m.id)))throw new ServiceUnavailableException('Changing membership');
  const schoolIds=[...new Set(cur.map(m=>m.institutionId))];
  if(schoolIds.length!==cur.length||schoolIds.length>5000)throw new ServiceUnavailableException('Institution limit');
  const schools=await tx.institution.findMany({where:{id:{in:schoolIds}},select:{id:true,code:true,name:true}});
  if(schools.length!==schoolIds.length||schools.some(s=>!s.code.startsWith('DEMO-')))throw new ServiceUnavailableException('Invalid synthetic scope');
  const rows=await tx.intervention.findMany({where:{riskCase:{institutionId:{in:schoolIds},periodId:p.id,rule:{domain:q.domain,purpose:q.purpose,code:{startsWith:'DEMO-RISK-'}}}},include:{riskCase:{include:{rule:true}},proposals:{orderBy:{revision:'desc'},take:1},tasks:true,outcomes:{orderBy:{verifiedAt:'desc'},take:1}},take:5001});
  if(rows.length>5000)throw new ServiceUnavailableException('Intervention limit');
  const membership=new Map(cur.map(m=>[m.institutionId,m.jurisdictionId]));
  if(rows.some(i=>i.riskCase.rule.scopeKey!=='INSTITUTION:'+i.riskCase.institutionId||membership.get(i.riskCase.institutionId!)!==i.riskCase.jurisdictionId))throw new ServiceUnavailableException('Unresolved case geography');
  const groups=q.groupBy==='INSTITUTION'?schools:await tx.jurisdiction.findMany({where:{id:{in:[...ids]},tier:q.groupBy},select:{id:true,code:true,name:true},orderBy:[{name:'asc'},{id:'asc'}]});
  if(groups.some(g=>!g.code.startsWith('DEMO-')))throw new ServiceUnavailableException('Non-synthetic group');
  const parts=q.groupBy==='INSTITUTION'?null:partition(root.id,groups.map(g=>g.id),stable,cur);
  const summarise=(set:Set<string>)=>{
   const selected=rows.filter(i=>set.has(i.riskCase.institutionId!));const states:Record<string,number>={};let cost=new Prisma.Decimal(0),overdue=0,verified=0;
   for(const i of selected){states[i.state]=(states[i.state]??0)+1;if(['APPROVED','ASSIGNED','IN_PROGRESS','AWAITING_VERIFICATION','VERIFIED','CLOSED'].includes(i.state)&&i.proposals[0]?.estimatedCost!=null&&i.proposals[0].currency==='KES')cost=cost.plus(i.proposals[0].estimatedCost);overdue+=i.tasks.filter(t=>!['COMPLETED','CANCELLED'].includes(t.state)&&t.dueAt<now).length;if(['VERIFIED','CLOSED'].includes(i.state)&&i.outcomes[0]?.result==='ACCEPTED')verified++;}
   return {total:selected.length,states,overdueTasks:overdue,acceptedCurrentOutcomes:verified,estimatedApprovedCost:cost.toFixed(2)};
  };
  const items=groups.map(g=>({...g,statistics:summarise(new Set(parts?parts.groups.get(g.id)??[]:[g.id]))}));
  await tx.auditEvent.create({data:{actor,action:'intervention.geographic.read',target:root.id,detail:{periodId:p.id,domain:q.domain,purpose:q.purpose,groupBy:q.groupBy}}});
  return {root,periodId:p.id,groupBy:q.groupBy,domain:q.domain,asOf:now.toISOString(),total:summarise(new Set(schoolIds)),items,unmappedInstitutionCount:parts?.unmapped.length??0,currency:'KES',costInterpretation:'ESTIMATES_NOT_EXPENDITURE',scope:'LIVE_WORKFLOW_STATE_LINKED_TO_CASE_PERIOD',synthetic:true};
 };
 return existingTx?work(existingTx):this.risk.run(actor,work);
 }
}
@ApiTags('intervention-geography') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('interventions')
export class InterventionGeographyController{
 constructor(private service:InterventionGeographyService){}
 @Get('geography/summary') read(@Req() r:ActorRequest,@Query() q:Scope){return this.service.read(r.actor,q);}
}
