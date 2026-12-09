import {Prisma} from '@prisma/client';
import {ServiceUnavailableException} from '@nestjs/common';
import {approvalStages} from './domain/intervention';
import {InterventionService} from './interventions';
import {scopedIntervention,type InterventionScope} from './workspace-intervention';
export async function executionAssignees(tx:Prisma.TransactionClient,s:InterventionScope,institutionId:string){
 if(s.directInstitutionId!==institutionId||!s.can('intervention:assign'))return [];
 const assignment=await tx.roleAssignment.findUniqueOrThrow({where:{id:s.assignmentId},select:{organisationId:true}});
 const now=new Date();
 const rows=await tx.roleAssignment.findMany({where:{organisationId:assignment.organisationId,institutionId,jurisdictionId:null,authorityScheme:'DEMO',principal:{active:true},revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],role:{permissions:{some:{permission:{code:'intervention:work'}}}},entitlements:{some:{domain:s.domain,purpose:s.purpose,sensitivity:'INTERNAL'}}},include:{role:true,organisation:true,receivedDelegations:true},take:101,orderBy:{id:'asc'}});
 if(rows.length>100)throw new ServiceUnavailableException('Assignee limit');
 return [...new Map(rows.filter(a=>a.role.organisationId===a.organisationId&&a.organisation.code.startsWith('DEMO-')&&!a.receivedDelegations.length&&(!['TSC','DEMO-TSC'].includes(a.organisation.code)||s.domain==='WORKFORCE')).map(a=>[a.principalId,{id:a.principalId,label:a.role.name+' · '+a.principalId.slice(0,8)}])).values()];
}
export async function executionRead(tx:Prisma.TransactionClient,s:InterventionScope,id:string,service:InterventionService){
 const {i,c,p,institutionId}=await scopedIntervention(tx,s,id,service);
 const now=new Date(),direct=s.directInstitutionId===institutionId,active=c.state==='VERIFIED';
 const plan=p.actionPlan as {milestones:{key:number;title:string;dueAt:string}[]};
 const tasks=await tx.interventionTask.findMany({where:{interventionId:id,proposalId:p.id},include:{evidence:{where:{sensitivity:'INTERNAL'},orderBy:{submittedAt:'desc'},take:201}},orderBy:{milestoneKey:'asc'},take:21});
 if(tasks.length>20||tasks.some(t=>t.evidence.length>200))throw new ServiceUnavailableException('Task evidence limit');
 const canAssign=direct&&active&&s.can('intervention:assign')&&i.state==='APPROVED'&&!!i.deadline&&i.deadline>now&&p.estimatedCost!==null&&approvalStages(p.estimatedCost).every(stage=>p.decisions.some(d=>d.stage===stage&&d.decision==='APPROVE'))&&plan.milestones.every(m=>new Date(m.dueAt)>now);
 const canComplete=direct&&active&&s.can('intervention:assign')&&i.state==='IN_PROGRESS'&&tasks.length===plan.milestones.length&&tasks.length>0&&tasks.every(t=>t.state==='COMPLETED'&&t.evidence.some(e=>e.attempt===t.attempt));
 return {id,version:i.version,state:i.state,readOnly:!direct,canAssign,canComplete,assignees:canAssign?await executionAssignees(tx,s,institutionId):[],milestones:plan.milestones,tasks:tasks.map(t=>{
  const own=direct&&active&&s.can('intervention:work')&&t.assigneeId===s.actor&&['ASSIGNED','IN_PROGRESS'].includes(i.state);
  const currentEvidence=t.evidence.filter(e=>e.attempt===t.attempt);
  return {id:t.id,milestoneKey:t.milestoneKey,title:t.title,dueAt:t.dueAt,state:t.state,version:t.version,attempt:t.attempt,assignedToMe:direct&&t.assigneeId===s.actor,completedAt:t.completedAt,overdue:!['COMPLETED','CANCELLED'].includes(t.state)&&t.dueAt<now,canStart:own&&t.state==='PENDING',canRecord:own&&t.state==='IN_PROGRESS'&&i.state==='IN_PROGRESS'&&currentEvidence.length<20,canComplete:own&&t.state==='IN_PROGRESS'&&currentEvidence.some(e=>e.submittedBy===s.actor),evidence:t.evidence.map(e=>({id:e.id,attempt:e.attempt,artifactRef:e.artifactRef,artifactHash:e.artifactHash,description:e.description,submittedAt:e.submittedAt}))};
 }),synthetic:true,evidenceVerification:'DECLARED_METADATA_ONLY'};
}
