import {Prisma,Domain} from '@prisma/client';
import {NotFoundException,ServiceUnavailableException} from '@nestjs/common';
import {masterContract} from './workspace-school-master';
import {PublicationRow} from './domain/publication';
export interface DataScope{actor:string;assignmentId:string;organisationCode?:string;direct?:boolean;schools:string[];periodId:string;domain:Domain;purpose:string;can:(p:string)=>boolean}
export function sourceFilter(s:DataScope){return {code:{startsWith:'DEMO-'},sensitivity:'INTERNAL' as const,domains:{has:s.domain},allowedPurposes:{has:s.purpose}};}
export function sourceSubmitAllowed(s:DataScope,source:{intakeChannel:string;submitterOrgCode:string|null}){return s.can('import:create')&&(source.intakeChannel==='LEGACY_SYNTHETIC'||source.submitterOrgCode===s.organisationCode&&(source.intakeChannel==='HOI'&&s.direct===true||source.intakeChannel==='AGENCY'&&s.direct===false));}
export function rowsAllowed(s:DataScope,rows:unknown[]){return rows.length>0&&rows.length<=500&&rows.every(v=>{const r=v as PublicationRow;return !!r&&s.schools.includes(r.institutionId)&&r.periodId===s.periodId;});}
export async function scopedBatch(tx:Prisma.TransactionClient,s:DataScope,id:string){
 const b=await tx.importBatch.findFirst({where:{id,synthetic:true,domain:s.domain,purpose:s.purpose,source:sourceFilter(s)},include:{source:{select:{code:true,name:true}},records:{select:{payload:true}},replacementCorrection:true}});
 if(!b||!rowsAllowed(s,b.records.map(r=>r.payload)))throw new NotFoundException();return b;
}
export async function correctionOriginal(tx:Prisma.TransactionClient,s:DataScope,c:{factId:string|null;issueId:string|null},permission:string){
 if(!s.can(permission))throw new NotFoundException();
 const original=c.factId?await tx.factRevision.findUnique({where:{id:c.factId},select:{batchId:true}}):c.issueId?await tx.validationIssue.findUnique({where:{id:c.issueId},select:{batchId:true}}):null;
 if(!original)throw new NotFoundException();await scopedBatch(tx,s,original.batchId);
}
export async function dataRegister(tx:Prisma.TransactionClient,s:DataScope){
 const now=new Date();
 const sources=await tx.dataSource.findMany({where:sourceFilter(s),select:{id:true,code:true,name:true,enabled:true,refreshHours:true,intakeChannel:true,submitterOrgCode:true,identifierScheme:true,contracts:{where:{approvedBy:{not:null},validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},select:{id:true,version:true,schema:true},take:21}},take:101,orderBy:{code:'asc'}});
 if(sources.length>100||sources.some(x=>x.contracts.length>20))throw new ServiceUnavailableException('Catalogue limit');
 const institutions=await tx.institution.findMany({where:{id:{in:s.schools},code:{startsWith:'DEMO-'}},select:{id:true,code:true,name:true},orderBy:{name:'asc'}});
 // Bounded candidate scan; never expose metadata for batches spanning other schools or periods.
 const candidates=await tx.importBatch.findMany({where:{synthetic:true,domain:s.domain,purpose:s.purpose,source:sourceFilter(s)},select:{id:true,state:true,createdAt:true,submittedBy:true,source:{select:{code:true,name:true}},records:{select:{payload:true},take:501}},take:501,orderBy:[{createdAt:'desc'},{id:'asc'}]});
 const allowed=candidates.filter(b=>rowsAllowed(s,b.records.map(r=>r.payload)));
 return {sources:sources.map(x=>({...x,canSubmit:sourceSubmitAllowed(s,x),contracts:x.contracts.map(c=>({id:c.id,version:c.version,kinds:(c.schema as {kinds?:string[]})?.kinds??[],schoolMaster:masterContract(c.schema)&&x.code==='DEMO-KEMIS'&&x.enabled&&s.direct===false&&s.organisationCode==='DEMO-MOE'&&s.can('admin:registry')&&s.can('registry:read')&&sourceSubmitAllowed(s,x)}))})),institutions,items:allowed.slice(0,100).map(b=>({id:b.id,state:b.state,createdAt:b.createdAt,source:b.source,rows:b.records.length,submittedByMe:b.submittedBy===s.actor})),canCreate:s.can('import:create'),truncated:candidates.length>500||allowed.length>100,synthetic:true};
}
export async function batchDetail(tx:Prisma.TransactionClient,s:DataScope,id:string){
 const b=await scopedBatch(tx,s,id),own=b.submittedBy===s.actor;
 const issues=await tx.validationIssue.findMany({where:{batchId:id},select:{id:true,rawRecordId:true,reasonCode:true,severity:true,state:true},take:501});
 const facts=await tx.factRevision.findMany({where:{batchId:id,state:'PUBLISHED'},select:{id:true,institutionId:true,periodId:true,dimensionKey:true,revision:true},take:501});
 const actions:string[]=[];
 if(b.state==='RECEIVED'&&s.can('import:validate'))actions.push('validate');
 if(!own&&s.can('import:approve')&&b.state==='VALIDATED')actions.push('approve');
 if(!own&&s.can('import:approve')&&['VALIDATED','REVIEW_REQUIRED','APPROVED'].includes(b.state))actions.push('reject');
 if(!own&&s.can('import:publish')&&b.state==='APPROVED')actions.push('publish');
 return {id,state:b.state,source:b.source,createdAt:b.createdAt,rowCount:b.records.length,upload:b.uploadHash?{sha256:b.uploadHash,format:b.uploadFormat,template:b.uploadTemplate,parserVersion:b.parserVersion}:null,issues:issues.slice(0,500),facts:facts.slice(0,500),actions,canRequestCorrection:own&&b.state==='VALIDATED'&&b.records.length===1&&!b.replacementCorrection&&s.can('correction:request'),correction:b.replacementCorrection?{id:b.replacementCorrection.id,state:b.replacementCorrection.state}:null,truncated:issues.length>500||facts.length>500,synthetic:true};
}
