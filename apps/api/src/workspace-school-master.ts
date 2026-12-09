import {Prisma} from '@prisma/client';
import {BadRequestException,ServiceUnavailableException} from '@nestjs/common';
import {educationLevels} from './domain/education-levels';
import type {ParsedUpload} from './spreadsheet-intake';
const code=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(v);
const sorted=(v:string[])=>[...v].sort().join('|');
export function masterContract(schema:unknown){return !!schema&&typeof schema==='object'&&!Array.isArray(schema)&&(schema as Record<string,unknown>).registryTemplate==='SCHOOL_MASTER_V1';}
export async function previewSchoolMaster(tx:Prisma.TransactionClient,scope:{schools:string[];jurisdictions:string[];periodId:string;actor:string;assignmentId:string;rootId:string;purpose:string},p:ParsedUpload){
 if(p.provenance.template!=='SCHOOL_MASTER'||!p.rows.length||p.rows.length>500)throw new BadRequestException('Invalid school master template');
 const period=await tx.academicPeriod.findUniqueOrThrow({where:{id:scope.periodId}}),now=new Date();
 const rows=p.rows.map(r=>{
  const v=r?.payload,name=v?.institutionName,subcounty=v?.educationSubCountyCode,levels=v?.levels,observed=new Date(r?.observedAt);
  if(r?.kind!=='SCHOOL_MASTER'||!code(r.institutionCode)||!code(subcounty)||typeof name!=='string'||!name.trim()||name!==name.trim()||name.length>120||/^[=+@-]|[\u0000-\u001f]/.test(name)||!Array.isArray(levels)||!levels.length||levels.length>educationLevels.length||new Set(levels).size!==levels.length||levels.some(l=>!educationLevels.some(e=>e===l))||!Number.isFinite(+observed)||observed<period.startsAt||observed>=period.endsAt||observed>now||Object.keys(v).length!==3)throw new BadRequestException('Invalid school master row');
  return {externalCode:r.institutionCode,name,subcounty,levels:levels as string[],observed};
 });
 const keys=[...new Set(rows.map(r=>r.externalCode))];
 const ids=await tx.institutionIdentifier.findMany({where:{source:'KEMIS',externalCode:{in:keys}},select:{institutionId:true,externalCode:true,validFrom:true,validUntil:true},take:20001});
 if(ids.length>20000)throw new ServiceUnavailableException('Identifier history limit');
 const institutions=await tx.institution.findMany({where:{id:{in:scope.schools},code:{startsWith:'DEMO-'}},select:{id:true,name:true,code:true,offeredLevels:{select:{level:true,validFrom:true,validUntil:true}},memberships:{where:{authorityScheme:'DEMO'},select:{jurisdictionId:true,validFrom:true,validUntil:true}}}});
 const jurisdictions=await tx.jurisdiction.findMany({where:{id:{in:scope.jurisdictions},tier:'SUBCOUNTY',code:{startsWith:'DEMO-'}},select:{id:true,code:true}});
 const active=(x:{validFrom:Date;validUntil:Date|null},t:Date)=>x.validFrom<=t&&(!x.validUntil||x.validUntil>t);
 const counts=new Map<string,number>();for(const r of rows)counts.set(r.externalCode,(counts.get(r.externalCode)??0)+1);
 const items=rows.map((r,index)=>{
  const base={row:index+2,externalCode:r.externalCode,submittedName:r.name,submittedSubCounty:r.subcounty,submittedLevels:r.levels};
  if(counts.get(r.externalCode)!>1)return {...base,status:'DUPLICATE_INPUT',differences:[]};
  const jurisdiction=jurisdictions.find(j=>j.code===r.subcounty);
  if(!jurisdiction)return {...base,status:'UNRESOLVED_JURISDICTION',differences:[]};
  const matches=ids.filter(i=>i.externalCode===r.externalCode&&active(i,r.observed));
  const school=matches.length===1?institutions.find(i=>i.id===matches[0].institutionId):undefined;
  // Unmapped, ambiguous and out-of-scope mappings deliberately share one result.
  if(!school)return {...base,status:'UNRESOLVED_IDENTIFIER',differences:[]};
  const membership=school.memberships.filter(m=>active(m,r.observed));
  const levels=school.offeredLevels.filter(l=>active(l,r.observed)).map(l=>l.level);
  if(membership.length!==1||!scope.jurisdictions.includes(membership[0].jurisdictionId)||!levels.length||new Set(levels).size!==levels.length)return {...base,status:'UNRESOLVED_IDENTIFIER',differences:[]};
  const differences:string[]=[];
  if(school.name!==r.name)differences.push('NAME');
  if(membership[0].jurisdictionId!==jurisdiction.id)differences.push('EDUCATION_SUBCOUNTY');
  if(sorted(levels)!==sorted(r.levels))differences.push('OFFERED_LEVELS');
  return {...base,status:differences.length?'REVIEW_REQUIRED':'MATCHED',differences,matchedSchool:{code:school.code,name:school.name,levels}};
 });
 await tx.auditEvent.create({data:{actor:scope.actor,action:'workspace.school-master.preview',target:scope.rootId,detail:{assignmentId:scope.assignmentId,domain:'LEARNERS',purpose:scope.purpose,uploadHash:p.provenance.sha256,rows:items.length,matched:items.filter(i=>i.status==='MATCHED').length}}});
 return {items,sha256:p.provenance.sha256,synthetic:true,registryChanged:false};
}
