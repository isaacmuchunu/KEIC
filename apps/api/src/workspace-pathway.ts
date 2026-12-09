import {Prisma,Domain} from '@prisma/client';
import {NotFoundException,ConflictException,ServiceUnavailableException,BadRequestException} from '@nestjs/common';
import {pathwayAnalysis,pathwayDigest,type School,type PathwayRow} from './domain/pathway-intelligence';
import {pathwayCodes,pathwayReferenceValid} from './domain/pathway-reference';
type Q={rootId:string;periodId:string;publicationVersion:number;domain:Domain;purpose:string;gradeCode:'G10'|'G11'|'G12';combinationCode?:string;demandPeriodId?:string;page?:number};
export async function readPathway(tx:Prisma.TransactionClient,q:Q,schoolIds:string[],demandSchoolIds:string[],includeResources:boolean){
 const period=await tx.academicPeriod.findUnique({where:{id:q.periodId},include:{curriculum:true}});
 const publication=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}});
 if(!period?.code.startsWith('DEMO-')||!period.curriculum.code.startsWith('DEMO-')||!publication?.synthetic)throw new NotFoundException();
 const demandPeriod=q.demandPeriodId?await tx.academicPeriod.findUnique({where:{id:q.demandPeriodId}}):period;
 if(!demandPeriod?.code.startsWith('DEMO-')||q.demandPeriodId&&(q.gradeCode!=='G10'||demandPeriod.curriculumId!==period.curriculumId||demandPeriod.year!==period.year-1||demandPeriod.term!==3||period.term!==1||demandPeriod.endsAt>period.startsAt))throw new ConflictException('Aligned demand requires Grade 9 Term 3 in the preceding year and Grade 10 Term 1 under the same curriculum');
 const combos=await tx.seniorCombinationReference.findMany({where:{curriculumId:period.curriculumId},include:{pathway:{select:{name:true}}},orderBy:[{pathwayCode:'asc'},{code:'asc'}],take:2001});
 if(combos.length>2000||combos.some(c=>!pathwayCodes.some(p=>p===c.pathwayCode)||c.subjectCodes.length!==3||new Set(c.subjectCodes).size!==3))throw new ServiceUnavailableException('Invalid pathway catalogue');
 const subjects=await tx.learningAreaReference.findMany({where:{curriculumId:period.curriculumId,code:{in:[...new Set(combos.flatMap(c=>c.subjectCodes))]}},select:{code:true,name:true},take:2001});
 const names=new Map(subjects.map(s=>[s.code,s.name]));
 if(combos.some(c=>c.subjectCodes.some(s=>!names.has(s))))throw new ServiceUnavailableException('Unresolved catalogue subject');
 const catalogue=combos.map(c=>({code:c.code,pathwayCode:c.pathwayCode,pathwayName:c.pathway.name,track:c.track,subjects:c.subjectCodes.map(code=>({code,name:names.get(code)!})),sourceRef:c.sourceRef}));
 const base={rootId:q.rootId,periodId:period.id,periodCode:period.code,demandPeriodId:demandPeriod.id,demandPeriodCode:demandPeriod.code,publicationVersion:publication.version,gradeCode:q.gradeCode,curriculumCode:period.curriculum.code,synthetic:true,definitionStatus:'DRAFT_SYNTHETIC',catalogue};
 if(!q.combinationCode)return {...base,combination:null,analysis:null};
 const combination=catalogue.find(c=>c.code===q.combinationCode);
 if(!combination)throw new BadRequestException('Unknown subject combination');
 const load=async(p:typeof demandPeriod,ids:string[],recordType:'DEMAND'|'OFFER',gradeCode:string)=>{
  if(ids.length>5000)throw new ServiceUnavailableException('Pathway institution limit');
  const offered=await tx.institutionLevel.findMany({where:{institutionId:{in:ids},level:recordType==='DEMAND'?'JUNIOR':'SENIOR',validFrom:{lt:p.endsAt},OR:[{validUntil:null},{validUntil:{gt:p.startsAt}}]},take:5001});
  if(offered.length>5000||new Set(offered.map(o=>o.institutionId)).size!==offered.length||offered.some(o=>o.validFrom>p.startsAt||o.validUntil&&o.validUntil<p.endsAt))throw new ConflictException('Changing offered-level eligibility');
  const eligible=offered.map(x=>x.institutionId),schools:School[]=await tx.institution.findMany({where:{id:{in:eligible},code:{startsWith:'DEMO-'}},select:{id:true,code:true,name:true}});
  if(schools.length!==eligible.length)throw new NotFoundException();
  const entries=await tx.publicationEntry.findMany({where:{publicationId:publication.id,fact:{institutionId:{in:eligible},periodId:p.id,domain:'LEARNERS',state:'PUBLISHED',pathway:{is:{recordType,gradeCode,pathwayCode:combination.pathwayCode,combinationCode:combination.code}},snapshot:{state:'PUBLISHED',batch:{synthetic:true,state:'PUBLISHED',purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:'LEARNERS'}}}}}},include:{fact:{include:{pathway:true,snapshot:{include:{batch:{include:{source:true}}}}}}},take:10001});
  if(entries.length>10000||entries.some(e=>!e.fact.pathway||!e.fact.snapshot.batch.source.code.startsWith('DEMO-')||e.fact.snapshot.observedAt<p.startsAt||e.fact.snapshot.observedAt>=p.endsAt||e.fact.snapshot.observedAt>publication.createdAt))throw new ServiceUnavailableException('Invalid pathway evidence');
  const rows:PathwayRow[]=entries.map(e=>{const {factId,...payload}=e.fact.pathway!;return {id:e.factId,institutionId:e.fact.institutionId,payload};});
  return {schools,rows};
 };
 const d=await load(demandPeriod,demandSchoolIds,'DEMAND','G9'),o=await load(period,schoolIds,'OFFER',q.gradeCode);
 let analysis;try{analysis=pathwayAnalysis({pathwayCode:combination.pathwayCode,combinationCode:combination.code,gradeCode:q.gradeCode,demandSchools:d.schools,offerSchools:o.schools,demandRows:d.rows,offerRows:o.rows,alignedDemand:!!q.demandPeriodId,includeResources,page:q.page??0});}catch{throw new ServiceUnavailableException('Pathway analysis integrity check failed');}
 return {...base,combination,analysis:{...analysis,lineageDigest:pathwayDigest([analysis.lineageDigest,q.rootId,q.purpose,publication.id,period.id,demandPeriod.id])}};
}
