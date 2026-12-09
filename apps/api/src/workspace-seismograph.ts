import {Prisma} from '@prisma/client';
import {BadRequestException,ConflictException,NotFoundException,ServiceUnavailableException} from '@nestjs/common';
import {seismograph,validateGraph,evidenceDigest,type Cohort,type Sample} from './domain/seismograph';
import {regularGrades,sneStages} from './domain/education-levels';
type Q={rootId:string;periodId:string;publicationVersion:number;purpose:string;assessmentCode:string;instrumentVersion:string;gradeCode:string;learningAreaCode:string;threshold?:number;previousPeriodId?:string;graphVersion?:number};
export async function readSeismograph(tx:Prisma.TransactionClient,q:Q,schoolIds:string[],previousIds?:string[]){
 const cohort:Cohort={assessmentCode:q.assessmentCode,instrumentVersion:q.instrumentVersion,gradeCode:q.gradeCode,learningAreaCode:q.learningAreaCode};
 if(Object.values(cohort).some(v=>typeof v!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(v))||![...regularGrades,...sneStages].includes(q.gradeCode))throw new BadRequestException('Invalid exact cohort');
 const pub=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}}),period=await tx.academicPeriod.findUnique({where:{id:q.periodId}});
 if(!pub?.synthetic||!period?.code.startsWith('DEMO-'))throw new NotFoundException();
 const prior=q.previousPeriodId?await tx.academicPeriod.findUnique({where:{id:q.previousPeriodId}}):null;
 if(q.previousPeriodId&&(!prior||!prior.code.startsWith('DEMO-')||prior.curriculumId!==period.curriculumId||prior.year>=period.year||prior.term!==period.term||prior.endsAt>period.startsAt||!previousIds))throw new ConflictException('Earlier matching term and curriculum required');
 const grade=await tx.gradeReference.findUnique({where:{curriculumId_code:{curriculumId:period.curriculumId,code:q.gradeCode}}});
 if(!grade)throw new BadRequestException('Unknown curriculum grade');
 const ref=await tx.competencyGraphReference.findFirst({where:{curriculumId:period.curriculumId,...cohort,synthetic:true,...(q.graphVersion?{version:q.graphVersion}:{})},orderBy:{version:'desc'}});
 if(q.graphVersion&&!ref)throw new NotFoundException();
 let graph;try{graph=ref?validateGraph(ref.graph):undefined;}catch{throw new ServiceUnavailableException('Invalid reference graph');}
 const load=async(p:typeof period,ids:string[]):Promise<Sample>=>{
  if(ids.length>5000)throw new ServiceUnavailableException('Institution limit');
  const levels=await tx.institutionLevel.findMany({where:{institutionId:{in:ids},level:grade.level,validFrom:{lt:p.endsAt},OR:[{validUntil:null},{validUntil:{gt:p.startsAt}}]},take:5001});
  if(levels.length>5000||new Set(levels.map(l=>l.institutionId)).size!==levels.length||levels.some(l=>l.validFrom>p.startsAt||l.validUntil&&l.validUntil<p.endsAt))throw new ConflictException('Changing offered-level eligibility');
  const eligible=levels.map(l=>l.institutionId);
  const rows=await tx.publicationEntry.findMany({where:{publicationId:pub.id,fact:{institutionId:{in:eligible},periodId:p.id,domain:'LEARNING',state:'PUBLISHED',competency:{is:cohort},snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:'LEARNING'}}}}}},include:{fact:{include:{competency:true,snapshot:{include:{batch:{include:{source:true}}}}}}},take:10001});
  if(rows.length>10000||rows.some(r=>!r.fact.competency||!r.fact.snapshot.batch.source.code.startsWith('DEMO-')||r.fact.snapshot.observedAt<p.startsAt||r.fact.snapshot.observedAt>=p.endsAt||r.fact.snapshot.observedAt>pub.createdAt))throw new ServiceUnavailableException('Assessment evidence integrity');
  return {periodId:p.id,schoolIds:eligible,cells:rows.map(r=>({id:r.factId,schoolId:r.fact.institutionId,competencyCode:r.fact.competency!.competencyCode,assessed:r.fact.competency!.assessed,attained:r.fact.competency!.attained}))};
 };
 const current=await load(period,schoolIds),previous=prior?await load(prior,previousIds!):undefined;
 let r;try{r=seismograph({cohort,current,previous,graph,threshold:q.threshold??70});}catch{throw new ServiceUnavailableException('Seismograph analytical integrity');}
 return {...r,rootId:q.rootId,periodId:period.id,periodCode:period.code,previousPeriodId:prior?.id??null,previousPeriodCode:prior?.code??null,publicationVersion:pub.version,graphReference:ref?{id:ref.id,version:ref.version,sourceRef:ref.sourceRef}:null,synthetic:true,lineageDigest:evidenceDigest([r.lineageDigest,ref?.id??null,q.rootId,q.purpose,pub.id])};
}
