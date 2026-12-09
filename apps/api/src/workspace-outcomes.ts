import {Prisma} from '@prisma/client';
import {InterventionService} from './interventions';
import {scopedIntervention,type InterventionScope} from './workspace-intervention';
export async function outcomeDetail(tx:Prisma.TransactionClient,s:InterventionScope,id:string,service:InterventionService){
 const {i,c,p,institutionId}=await scopedIntervention(tx,s,id,service);
 const independent=s.directInstitutionId===institutionId&&s.can('intervention:verify')&&p.authorId!==s.actor&&!p.decisions.some(d=>d.actorId===s.actor)&&!await tx.interventionTask.count({where:{interventionId:id,assigneeId:s.actor}})&&!await tx.interventionEvidence.count({where:{interventionId:id,submittedBy:s.actor}});
 const items=await tx.outcomeVerification.findMany({where:{interventionId:id},select:{id:true,implementationSequence:true,result:true,conclusion:true,limitations:true,measurement:true,verifiedAt:true},orderBy:{verifiedAt:'desc'},take:101});
 const latest=items[0],completion=await tx.interventionTransition.findFirst({where:{interventionId:id,action:'IMPLEMENTATION_COMPLETED'},orderBy:{sequence:'desc'}});
 const canVerify=Boolean(independent&&c.state==='VERIFIED'&&i.state==='AWAITING_VERIFICATION'&&completion&&!items.some(o=>o.implementationSequence===completion.sequence));
 const actions:string[]=[];
 if(independent&&latest){if(i.state==='VERIFIED'&&latest.result==='ACCEPTED')actions.push('close');if(c.state==='VERIFIED'&&i.state==='AWAITING_VERIFICATION'&&latest.result!=='ACCEPTED'&&latest.implementationSequence===completion?.sequence)actions.push('return_for_work');if(c.state==='VERIFIED'&&i.state==='CLOSED')actions.push('reopen');}
 const e=p.evidenceEvaluationId?await tx.riskEvaluation.findUnique({where:{id:p.evidenceEvaluationId},include:{indicator:{include:{period:true,publication:true,definition:true}}}}):null;
 const a=e?.indicator,publication=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
 // Candidate selection is preliminary; verification rechecks exact lineage, freshness, timing, source support and target atomically.
 const candidates=canVerify&&a&&publication&&publication.version>a.publication.version?await tx.analyticalSnapshot.findMany({where:{publicationId:publication.id,definitionId:a.definitionId,dimensionKey:a.dimensionKey,institutionId,purpose:s.purpose,scopeKey:a.scopeKey,jurisdictionId:a.jurisdictionId,suppressed:false,value:{not:null},period:{id:{not:a.periodId},code:{startsWith:'DEMO-'},curriculumId:a.period.curriculumId,startsAt:{gte:a.period.endsAt}}},select:{id:true,value:true,period:{select:{code:true,year:true,term:true}},publication:{select:{version:true}}},take:101,orderBy:{id:'asc'}}):[];
 return {id,version:i.version,state:i.state,readOnly:!s.directInstitutionId,canVerify,actions,baseline:a&&!a.suppressed?{value:a.value,unit:a.definition.unit,period:a.period.code,publication:a.publication.version}:null,target:p.targetValue,direction:p.targetDirection,candidates:candidates.slice(0,100),items:items.slice(0,100),truncated:items.length>100||candidates.length>100,synthetic:true,interpretation:'OBSERVATIONAL_NOT_CAUSAL'};
}
