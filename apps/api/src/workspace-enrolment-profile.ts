import {Prisma,Domain,Level} from '@prisma/client';
import {BadRequestException,ConflictException,ServiceUnavailableException} from '@nestjs/common';
import {metric,calculate,type Filters} from './domain/analytics';
import {factInclude,toFact} from './intelligence';
import {educationLevels} from './domain/education-levels';
import {reportDigest,type ReportPayload,type ReportRow} from './domain/report-document';
import {canonical} from './domain/import-validation';
interface ProfileQuery{rootId:string;periodId:string;publicationVersion:number;metric:string;domain:Domain;purpose:string;dimensions?:string}
export async function enrolmentProfile(tx:Prisma.TransactionClient,q:ProfileQuery,root:{id:string;code:string;name:string},schoolIds:string[]):Promise<ReportPayload>{
 if(q.metric!=='reported_enrolment'||q.domain!=='LEARNERS')throw new BadRequestException('Enrolment profile requires reported enrolment');
 let f:Filters;try{const x=JSON.parse(q.dimensions??'{}');if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!['level','gradeCode'].includes(k))||typeof x.level!=='string'||!educationLevels.includes(x.level)||x.gradeCode!==undefined&&typeof x.gradeCode!=='string')throw Error();f=x;}catch{throw new BadRequestException('Choose one education level and optionally a grade or SNE stage; clear the sex filter');}
 const period=await tx.academicPeriod.findUniqueOrThrow({where:{id:q.periodId}}),publication=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
 if(!publication||publication.version!==q.publicationVersion)throw new ConflictException('Latest publication required');
 const offered=await tx.institutionLevel.findMany({where:{institutionId:{in:schoolIds},level:f.level as Level,validFrom:{lt:period.endsAt},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]},take:5001});
 const ids=[...new Set(offered.map(x=>x.institutionId))].sort();
 if(offered.length>5000||ids.length!==offered.length||offered.some(x=>x.validFrom>period.startsAt||x.validUntil&&x.validUntil<period.endsAt))throw new ConflictException('Changing offered-level cohort');
 if(!ids.length)throw new ConflictException('No eligible institutions for selected level');
 const grades=await tx.gradeReference.findMany({where:{curriculumId:period.curriculumId,level:f.level as Level,...(f.gradeCode?{code:f.gradeCode}:{})},orderBy:[{sequence:'asc'},{code:'asc'}],take:31});
 if(!grades.length||grades.length>30)throw new BadRequestException('No eligible grade or stage');
 const entries=await tx.publicationEntry.findMany({where:{publicationId:publication.id,fact:{institutionId:{in:ids},periodId:period.id,domain:'LEARNERS',state:'PUBLISHED',enrolment:{is:{level:f.level as Level,gradeCode:{in:grades.map(g=>g.code)}}},snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:'LEARNERS'}}}}}},include:{fact:{include:factInclude}},take:10001});
 if(!entries.length||entries.length>10000)throw new ServiceUnavailableException('Missing or excessive profile facts');
 const now=new Date();if(entries.some(e=>{const x=e.fact.snapshot,s=x.batch.source,age=(+now-+x.observedAt)/3600000;return !s.code.startsWith('DEMO-')||s.refreshHours===null||age<0||age>s.refreshHours;}))throw new ConflictException('Profile source freshness gate');
 const m=metric(q.metric)!,facts=entries.map(e=>toFact(e.fact)),rows:ReportRow[]=[],used=new Set<string>();
 for(const grade of grades)for(const sex of ['M','F','UNKNOWN']){
  const r=calculate(m,facts,ids,{level:f.level,gradeCode:grade.code,sexCode:sex},{minimumCoverage:100,minimumCohort:null});
  if(r.status!=='AVAILABLE'||r.value===null||r.reportingInstitutions!==ids.length||r.missingMeasureRows!==0)throw new ConflictException('Incomplete grade/stage and sex cells; explicit zero required for no learners');
  r.factIds.forEach(id=>used.add(id));
  rows.push({code:grade.code+'|'+sex,name:grade.code.replace(/^SNE_/,'').replaceAll('_',' ')+' / '+(sex==='M'?'Boys / male':sex==='F'?'Girls / female':'Unknown sex'),unit:'learners',value:r.value,reporting:r.reportingInstitutions,expected:r.expectedInstitutions,coverage:r.coveragePercent!});
 }
 if(used.size!==entries.length)throw new ConflictException('Unexpected or incompatible enrolment cells');
 const dates=entries.map(e=>e.fact.snapshot.observedAt.toISOString()).sort();
 return {rootName:root.name,rootCode:root.code,periodCode:period.code,publicationVersion:publication.version,metric:q.metric,metricVersion:m.version,dimensions:canonical(f),domain:q.domain,purpose:q.purpose,rows,lineageDigest:reportDigest({ids:[...used].sort(),publication:publication.id} as unknown as ReportPayload),oldestObservation:dates[0],latestObservation:dates.at(-1)!};
}
