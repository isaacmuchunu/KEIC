import {Prisma,Domain} from '@prisma/client';
import {NotFoundException,ServiceUnavailableException,ConflictException} from '@nestjs/common';
import {factInclude,toFact} from './intelligence';
import {schoolGenome,genomeDigest} from './domain/schoolgenome';
import {pathwayReferenceValid} from './domain/pathway-reference';
import type {EducationLevel} from './domain/education-levels';
import type {InterventionService} from './interventions';
import type {RiskCaseService} from './risk-cases';
type Query={rootId:string;periodId:string;publicationVersion:number;purpose:string;schoolId?:string;history?:number;search?:string;page?:number};
type AuthorisedPeriod={id:string;code:string;year:number;term:number;startsAt:Date;endsAt:Date;curriculumId:string};
type Rights={domains:Domain[];riskDomains:Domain[];interventionDomains:Domain[]};
export async function genomeDirectory(tx:Prisma.TransactionClient,q:Query,schoolIds:string[]){
 if(schoolIds.length>5000)throw new ServiceUnavailableException('Institution limit');
 const search=q.search?.trim()??'',page=q.page??0;
 const where:Prisma.InstitutionWhereInput={id:{in:schoolIds},code:{startsWith:'DEMO-'},...(search?{OR:[{name:{contains:search,mode:'insensitive'}},{code:{contains:search,mode:'insensitive'}}]}:{})};
 const [schools,total]=await Promise.all([tx.institution.findMany({where,select:{id:true,name:true,code:true},orderBy:[{code:'asc'},{id:'asc'}],skip:page*100,take:100}),tx.institution.count({where})]);
 return {rootId:q.rootId,periodId:q.periodId,publicationVersion:q.publicationVersion,schools,total,page,synthetic:true};
}
export async function readGenome(tx:Prisma.TransactionClient,q:Query,periods:AuthorisedPeriod[],rights:Rights,cases:RiskCaseService,interventions:InterventionService){
 const school=await tx.institution.findFirst({where:{id:q.schoolId,code:{startsWith:'DEMO-'}},select:{id:true,name:true,code:true}});
 const publication=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}});
 if(!school||!publication?.synthetic)throw new NotFoundException();
 const snapshots=[];
 for(const p of periods){
  const offered=await tx.institutionLevel.findMany({where:{institutionId:school.id,validFrom:{lt:p.endsAt},OR:[{validUntil:null},{validUntil:{gt:p.startsAt}}]},orderBy:{level:'asc'},take:6});
  if(offered.length>5||new Set(offered.map(x=>x.level)).size!==offered.length||offered.some(x=>x.validFrom>p.startsAt||x.validUntil&&x.validUntil<p.endsAt))throw new ConflictException('Changing offered-level eligibility');
  const entries=await tx.publicationEntry.findMany({where:{publicationId:publication.id,fact:{institutionId:school.id,periodId:p.id,domain:{in:rights.domains},state:'PUBLISHED',inclusion:{is:null},snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose}}}}}},include:{fact:{include:factInclude}},take:1001});
  if(entries.length>1000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')||!e.fact.snapshot.batch.source.domains.includes(e.fact.domain)||e.fact.snapshot.observedAt>publication.createdAt))throw new ServiceUnavailableException('Genome evidence integrity or limit');
  const facts=entries.map(e=>({...toFact(e.fact),sourceCode:e.fact.snapshot.batch.source.code}));
  for(const f of facts.filter(f=>f.kind==='PATHWAY'))if(!await pathwayReferenceValid(tx,p.curriculumId,f.payload))throw new ServiceUnavailableException('Unresolved pathway reference');
  snapshots.push({...p,startsAt:p.startsAt.toISOString(),endsAt:p.endsAt.toISOString(),levels:offered.map(o=>o.level as EducationLevel),facts});
 }
 let genome;try{genome=schoolGenome(school,snapshots,rights.domains);}catch{throw new ServiceUnavailableException('Genome analytical integrity check failed');}
 // Operational state is current, deliberately not reconstructed at the selected publication date.
 const operational=[];
 for(const domain of rights.domains){
  const scope={institutionId:school.id,domain,purpose:q.purpose};
  const filter={institutionId:school.id,periodId:q.periodId,rule:{domain,purpose:q.purpose,scopeKey:'INSTITUTION:'+school.id,code:{startsWith:'DEMO-RISK-'}}};
  const risks=rights.riskDomains.includes(domain)?await tx.riskCase.findMany({where:filter,select:{id:true},orderBy:{id:'asc'},take:101}):null;
  const actions=rights.interventionDomains.includes(domain)?await tx.intervention.findMany({where:{riskCase:filter},select:{id:true},orderBy:{id:'asc'},take:101}):null;
  const riskItems=[];for(const x of risks?.slice(0,100)??[]){const c=await cases.find(tx,x.id,scope);riskItems.push({id:c.id,state:c.state,severity:c.severity,version:c.version,overdue:!!c.reviewDueAt&&c.reviewDueAt<=new Date()&&!['CLOSED','RESOLVED','DISMISSED'].includes(c.state)});}
  const interventionItems=[];for(const x of actions?.slice(0,100)??[]){
   const {i}=await interventions.scoped(tx,x.id,scope);
   const latest=await tx.outcomeVerification.findFirst({where:{interventionId:i.id},orderBy:[{verifiedAt:'desc'},{id:'asc'}],select:{result:true,verifiedAt:true,implementationSequence:true}});
   interventionItems.push({id:i.id,state:i.state,version:i.version,category:i.category,latestVerification:latest?{...latest,verifiedAt:latest.verifiedAt.toISOString()}:null});
  }
  operational.push({domain,risks:risks?{items:riskItems,truncated:risks.length>100}:null,interventions:actions?{items:interventionItems,truncated:actions.length>100}:null});
 }
 return {...genome,rootId:q.rootId,periodId:q.periodId,publicationVersion:publication.version,publicationCreatedAt:publication.createdAt.toISOString(),synthetic:true,definitionStatus:'DRAFT_SYNTHETIC',operational:{asOf:new Date().toISOString(),periodId:q.periodId,domains:operational,interpretation:'CURRENT_WORKFLOW_STATE_NOT_PUBLICATION_HISTORY'},lineageDigest:genomeDigest([genome.lineageDigest,q.rootId,q.purpose,publication.id])};
}
