import {Prisma,Domain} from '@prisma/client';
import {BadRequestException,ConflictException,NotFoundException,ServiceUnavailableException} from '@nestjs/common';
import {inclusionKinds,inclusionDomain,inclusionCategories,type InclusionKind} from './domain/inclusion-catalogue';
import {inclusionFilter,inclusionAnalysis,inclusionDigest,type InclusiveRow} from './domain/inclusion-intelligence';
import {factInclude,toFact} from './intelligence';
type Query={rootId:string;periodId:string;publicationVersion:number;domain:Domain;purpose:string;kind:string;dimensions:string;page?:number;budgetUnits?:number};
export async function readInclusion(tx:Prisma.TransactionClient,q:Query,schoolIds:string[],allowSchoolResources:boolean){
 const kind=inclusionKinds.find(k=>k===q.kind);
 if(!kind||inclusionDomain[kind]!==q.domain)throw new NotFoundException();
 if(q.budgetUnits!==undefined&&(!allowSchoolResources||kind==='INCLUSION'))throw new NotFoundException();
 let filters;try{filters=inclusionFilter(kind,JSON.parse(q.dimensions));}catch{throw new BadRequestException('Select one exact inclusion cohort or resource category');}
 const period=await tx.academicPeriod.findUnique({where:{id:q.periodId}});
 const publication=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}});
 if(!period?.code.startsWith('DEMO-')||!publication?.synthetic)throw new NotFoundException();
 if(schoolIds.length>5000)throw new ServiceUnavailableException('Institution limit');
 let eligible=schoolIds;
 if(kind==='INCLUSION'){
  const grade=await tx.gradeReference.findUnique({where:{curriculumId_code:{curriculumId:period.curriculumId,code:filters.gradeCode!}}});
  if(!grade||grade.level!==filters.level)throw new BadRequestException('Invalid curriculum cohort');
  const levels=await tx.institutionLevel.findMany({where:{institutionId:{in:schoolIds},level:grade.level,validFrom:{lt:period.endsAt},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]},take:5001});
  if(levels.length>5000||new Set(levels.map(l=>l.institutionId)).size!==levels.length||levels.some(l=>l.validFrom>period.startsAt||l.validUntil&&l.validUntil<period.endsAt))throw new ConflictException('Changing offered-level eligibility');
  eligible=levels.map(l=>l.institutionId);
 }
 const schools=await tx.institution.findMany({where:{id:{in:eligible},code:{startsWith:'DEMO-'}},select:{id:true,code:true,name:true}});
 if(schools.length!==eligible.length)throw new NotFoundException();
 const cat={categoryCode:filters.categoryCode};
 const typed:Prisma.FactRevisionWhereInput=kind==='INCLUSION'?{inclusion:{is:{gradeCode:filters.gradeCode,provisionMode:filters.provisionMode}}}:kind==='INCLUSION_ACCESS'?{inclusionAccess:{is:cat}}:kind==='INCLUSION_DEVICE'?{inclusionDevice:{is:cat}}:{inclusionStaff:{is:cat}};
 const entries=await tx.publicationEntry.findMany({where:{publicationId:publication.id,fact:{...typed,institutionId:{in:eligible},periodId:period.id,domain:q.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',domains:{has:q.domain},allowedPurposes:{has:q.purpose}}}}}},include:{fact:{include:factInclude}},take:10001});
 if(entries.length>10000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')||e.fact.snapshot.observedAt<period.startsAt||e.fact.snapshot.observedAt>=period.endsAt||e.fact.snapshot.observedAt>publication.createdAt))throw new ServiceUnavailableException('Inclusion evidence integrity');
 const facts:InclusiveRow[]=entries.map(e=>{const f=toFact(e.fact);if(f.kind!==kind)throw new ServiceUnavailableException('Inclusion subtype integrity');return {id:f.id,institutionId:f.institutionId,payload:f.payload};});
 let result;try{result=inclusionAnalysis({kind,filters,schools,facts,allowSchoolResources,page:q.page??0,budgetUnits:q.budgetUnits});}catch{throw new ServiceUnavailableException('Inclusion calculation integrity');}
 return {...result,rootId:q.rootId,periodId:period.id,periodCode:period.code,publicationVersion:publication.version,domain:q.domain,synthetic:true,definitionStatus:'DRAFT_SYNTHETIC',lineageDigest:inclusionDigest([result.lineageDigest,q.rootId,q.purpose,publication.id,period.id])};
}
