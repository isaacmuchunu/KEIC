import {Prisma,Domain} from '@prisma/client';
import {NotFoundException,ConflictException,ServiceUnavailableException} from '@nestjs/common';
import {nextStage} from './domain/intervention';
import {interventionNext,type InterventionAction} from './domain/workflow';
import {InterventionService} from './interventions';
export interface InterventionScope{
 actor:string;assignmentId:string;schools:string[];periodId:string;domain:Domain;purpose:string;
 directInstitutionId:string|null;can:(permission:string)=>boolean;
}
const filter=(s:InterventionScope)=>({institutionId:{in:s.schools},periodId:s.periodId,rule:{domain:s.domain,purpose:s.purpose,code:{startsWith:'DEMO-RISK-'}}});
export async function interventionRegister(tx:Prisma.TransactionClient,s:InterventionScope,service:InterventionService){
 const rows=await tx.intervention.findMany({where:{riskCase:filter(s)},include:{riskCase:{select:{institutionId:true,rule:{select:{scopeKey:true}}}},proposals:{orderBy:{revision:'desc'},take:1,select:{title:true,revision:true,estimatedCost:true,currency:true}}},orderBy:[{updatedAt:'desc'},{id:'asc'}],take:101});
 const schools=await tx.institution.findMany({where:{id:{in:s.schools}},select:{id:true,name:true,code:true}});
 const names=new Map(schools.map(i=>[i.id,i]));
 for(const i of rows){if(!i.riskCase.institutionId||!i.proposals[0])throw new ServiceUnavailableException('Unresolved intervention');await service.scopedCase(tx,i.caseId,{institutionId:i.riskCase.institutionId,domain:s.domain,purpose:s.purpose});}
 const eligible=s.directInstitutionId&&s.can('intervention:draft')?await tx.riskCase.findMany({where:{...filter(s),state:'VERIFIED',institutionId:s.directInstitutionId},select:{id:true,rule:{select:{name:true}}},orderBy:{id:'asc'},take:101}):[];
 for(const c of eligible)await service.scopedCase(tx,c.id,{institutionId:s.directInstitutionId!,domain:s.domain,purpose:s.purpose});
 return {items:rows.slice(0,100).map(i=>({id:i.id,state:i.state,version:i.version,category:i.category,deadline:i.deadline,institution:names.get(i.riskCase.institutionId!),...i.proposals[0]})),eligibleCases:eligible.slice(0,100).map(c=>({id:c.id,rule:c.rule.name})),truncated:rows.length>100||eligible.length>100,readOnly:!s.directInstitutionId,synthetic:true};
}
export async function scopedIntervention(tx:Prisma.TransactionClient,s:InterventionScope,id:string,service:InterventionService){
 const row=await tx.intervention.findFirst({where:{id,riskCase:filter(s)},select:{riskCase:{select:{institutionId:true}}}});
 const institutionId=row?.riskCase.institutionId;if(!institutionId)throw new NotFoundException();
 return {...await service.scoped(tx,id,{institutionId,domain:s.domain,purpose:s.purpose}),institutionId};
}
export async function interventionDetail(tx:Prisma.TransactionClient,s:InterventionScope,id:string,service:InterventionService){
 const {i,c,p,institutionId}=await scopedIntervention(tx,s,id,service);
 const now=new Date(),direct=!!s.directInstitutionId,owner=p.authorId===s.actor;
 const actions=direct?(['submit','review','cancel'] as const).filter(action=>{
  if(!s.can(action==='review'?'intervention:review':'intervention:draft')||(action==='review'?owner:!owner))return false;
  if(action!=='cancel'&&c.state!=='VERIFIED')return false;
  if(action==='submit'&&(!i.deadline||i.deadline<=now||(i.state==='REVISION_REQUIRED'&&p.decisions.length)))return false;
  try{interventionNext(i.state,action as InterventionAction);return true;}catch{return false;}
 }):[];
 const stage=p.estimatedCost!==null&&p.currency==='KES'?nextStage(p.estimatedCost,p.decisions):null;
 const authorities=direct&&s.can('intervention:approve')&&i.state==='UNDER_REVIEW'&&c.state==='VERIFIED'&&i.deadline&&i.deadline>now&&!owner&&!p.decisions.some(d=>d.actorId===s.actor)&&stage&&p.estimatedCost!==null?
 await tx.approvalAuthority.findMany({where:{assignmentId:s.assignmentId,category:i.category,action:stage,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],monetaryLimit:{gte:p.estimatedCost}},select:{id:true,action:true,monetaryLimit:true},take:101}):[];
 if(authorities.length>100)throw new ServiceUnavailableException('Authority limit');
 const proposals=await tx.interventionProposal.findMany({where:{interventionId:id},select:{id:true,revision:true,title:true,rationale:true,expectedOutcome:true,estimatedCost:true,currency:true,targetValue:true,targetDirection:true,evidenceEvaluationId:true,actionPlan:true,decisions:{select:{stage:true,decision:true,rationale:true,decidedAt:true}}},orderBy:{revision:'desc'},take:51});
 const history=await tx.interventionTransition.findMany({where:{interventionId:id},select:{sequence:true,fromState:true,toState:true,action:true,rationale:true,occurredAt:true},orderBy:{sequence:'desc'},take:101});
 const institution=await tx.institution.findUniqueOrThrow({where:{id:institutionId},select:{id:true,name:true,code:true}});
 return {intervention:{id:i.id,caseId:c.id,state:i.state,category:i.category,version:i.version,deadline:i.deadline,institution},proposals:proposals.slice(0,50),history:history.slice(0,100),actions,authorities,stage,canRevise:direct&&owner&&s.can('intervention:draft')&&c.state==='VERIFIED'&&['DRAFT','REVISION_REQUIRED'].includes(i.state),truncated:proposals.length>50||history.length>100,readOnly:!direct,synthetic:true};
}
export function requireDirect(s:InterventionScope,institutionId:string,permission:string){
 if(s.directInstitutionId!==institutionId||!s.can(permission))throw new NotFoundException();
}
export async function verifiedCase(tx:Prisma.TransactionClient,s:InterventionScope,id:string,service:InterventionService){
 if(!s.directInstitutionId||!s.can('intervention:draft'))throw new NotFoundException();
 const c=await service.scopedCase(tx,id,{institutionId:s.directInstitutionId,domain:s.domain,purpose:s.purpose});
 if(c.periodId!==s.periodId)throw new NotFoundException();
 if(c.state!=='VERIFIED')throw new ConflictException('Verified risk case required');
 return c;
}
