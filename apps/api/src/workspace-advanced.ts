import {Prisma,Domain} from '@prisma/client';
import {BadRequestException,NotFoundException,ServiceUnavailableException,ConflictException} from '@nestjs/common';
import {factInclude,toFact} from './intelligence';
import {advancedProfile,profileFor,profileFilters,type ProfileFact} from './domain/advanced-profile';
import {createHash} from 'node:crypto';
import {canonical} from './domain/import-validation';
type Query={rootId:string;periodId:string;publicationVersion:number;domain:Domain;purpose:string;profile:string;dimensions?:string;previousPeriodId?:string};
export async function readAdvancedProfile(tx:Prisma.TransactionClient,q:Query,schoolIds:string[],previousSchoolIds?:string[]){
 const profile=profileFor(q.profile);
 if(!profile||profile.domain!==q.domain)throw new NotFoundException();
 let filters;try{filters=profileFilters(profile,JSON.parse(q.dimensions??'{}'));}catch{throw new BadRequestException('Select an exact supported profile cohort');}
 const publication=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}});
 const period=await tx.academicPeriod.findUnique({where:{id:q.periodId}});
 if(!publication?.synthetic||!period?.code.startsWith('DEMO-'))throw new NotFoundException();
 const previous=q.previousPeriodId?await tx.academicPeriod.findUnique({where:{id:q.previousPeriodId}}):null;
 if(q.previousPeriodId&&(!previous||!previous.code.startsWith('DEMO-')||previous.term!==period.term||previous.year>=period.year||previous.endsAt>period.startsAt||previous.curriculumId!==period.curriculumId||!previousSchoolIds))throw new ConflictException('Comparison requires an earlier matching term and curriculum');
 const load=async(p:typeof period,ids:string[])=>{
  if(ids.length>5000)throw new ServiceUnavailableException('Profile institution limit');
  const gradeCode=filters.gradeCode??filters.originGradeCode;
  let eligible=ids;
  if(gradeCode){
   const grade=await tx.gradeReference.findUnique({where:{curriculumId_code:{curriculumId:p.curriculumId,code:gradeCode}}});
   if(!grade)throw new BadRequestException('Unknown curriculum grade');
   const offered=await tx.institutionLevel.findMany({where:{institutionId:{in:ids},level:grade.level,validFrom:{lt:p.endsAt},OR:[{validUntil:null},{validUntil:{gt:p.startsAt}}]},take:5001});
   if(offered.length>5000||offered.some(x=>x.validFrom>p.startsAt||x.validUntil&&x.validUntil<p.endsAt)||new Set(offered.map(x=>x.institutionId)).size!==offered.length)throw new ConflictException('Changing offered-level eligibility');
   eligible=offered.map(x=>x.institutionId);
  }
  const entries=await tx.publicationEntry.findMany({where:{publicationId:publication.id,fact:{institutionId:{in:eligible},periodId:p.id,domain:q.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:q.domain}}}}}},include:{fact:{include:factInclude}},take:10001});
  if(entries.length>10000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')))throw new ServiceUnavailableException('Profile fact or source limit');
  const facts:ProfileFact[]=entries.map(e=>({...toFact(e.fact),sourceCode:e.fact.snapshot.batch.source.code}));
  return {schoolIds:eligible,facts};
 };
 const current=await load(period,schoolIds),baseline=previous?await load(previous,previousSchoolIds!):undefined;
 let result;try{result=advancedProfile(profile,filters,current.schoolIds,current.facts,baseline);}catch{throw new ServiceUnavailableException('Profile analytical integrity check failed');}
 return {...result,rootId:q.rootId,periodId:period.id,periodCode:period.code,publicationVersion:publication.version,previousPeriodId:previous?.id??null,previousPeriodCode:previous?.code??null,synthetic:true,definitionStatus:'DRAFT_SYNTHETIC',lineageDigest:createHash('sha256').update(canonical([result.lineageDigest,q.rootId,q.domain,q.purpose,publication.version,period.id,previous?.id??null])).digest('hex')};
}
