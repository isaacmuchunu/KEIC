import {BadRequestException,ServiceUnavailableException,NotFoundException} from '@nestjs/common';
import {IsUUID,IsIn,IsString,Length,Matches} from 'class-validator';
import {createHash} from 'node:crypto';
import {Prisma} from '@prisma/client';
import {kindDomain,Kind,canonical} from './domain/import-validation';
import {parseBatchCsv} from './domain/csv';
import type {DataScope} from './workspace-data';
export const templates=['ENVELOPE',...Object.keys(kindDomain),'SCHOOL_MASTER'] as string[];
export class SpreadsheetBatch{
 @IsUUID() sourceId:string;
 @IsUUID() contractId:string;
 @IsString() @Length(8,120) idempotencyKey:string;
 @IsIn(['CSV','XLSX']) fileFormat:'CSV'|'XLSX';
 @IsIn(templates) template:string;
 @IsString() @Length(4,240000) @Matches(/^[A-Za-z0-9+/]+={0,2}$/) contentBase64:string;
}
export interface UploadProvenance{sha256:string;format:'CSV'|'XLSX';template:string;parserVersion:string}
type ParsedRow={institutionId?:string;institutionCode?:string;periodId?:string;kind:Kind|'SCHOOL_MASTER';observedAt:string;payload:Record<string,unknown>};
export interface ParsedUpload{rows:ParsedRow[];provenance:UploadProvenance}
export async function parseSpreadsheet(d:SpreadsheetBatch):Promise<ParsedUpload>{
 const raw=Buffer.from(d.contentBase64,'base64');
 if(!raw.length||raw.length>180000||raw.toString('base64')!==d.contentBase64)throw new BadRequestException('Invalid upload');
 const sha256=createHash('sha256').update(raw).digest('hex'),base=process.env.KEIC_ANALYTICS_URL,token=process.env.KEIC_ANALYTICS_TOKEN;
 if(!base||!token||token.length<32)throw new ServiceUnavailableException('Spreadsheet parser not configured');
 let url:URL;try{url=new URL(base);if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||url.pathname!=='/'||url.protocol==='http:'&&!['127.0.0.1','localhost','analytics'].includes(url.hostname))throw Error();}catch{throw new ServiceUnavailableException('Invalid internal parser configuration');}
 let response:Response;try{response=await fetch(new URL('/v1/parse',url),{method:'POST',headers:{'Content-Type':'application/json','X-KEIC-Internal-Token':token},body:JSON.stringify({fileFormat:d.fileFormat,template:d.template,contentBase64:d.contentBase64}),redirect:'error',signal:AbortSignal.timeout(15000)});}catch{throw new ServiceUnavailableException('Spreadsheet parser unavailable');}
 if(response.status===400||response.status===413)throw new BadRequestException('Invalid aggregate spreadsheet');
 if(!response.ok||!response.body)throw new ServiceUnavailableException('Spreadsheet parser unavailable');
 let p:any;try{const reader=response.body.getReader(),parts:Uint8Array[]=[];let bytes=0;while(true){const r=await reader.read();if(r.done)break;bytes+=r.value.length;if(bytes>1000000){await reader.cancel();throw Error();}parts.push(r.value);}p=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw new ServiceUnavailableException('Invalid parser response');}
 if(p.sha256!==sha256||p.parserVersion!=='KEIC-SPREADSHEET-v1'||!Array.isArray(p.rows)||p.rows.length<1||p.rows.length>500)throw new ServiceUnavailableException('Parser integrity check failed');
 return {rows:p.rows,provenance:{sha256,format:d.fileFormat,template:d.template,parserVersion:p.parserVersion}};
}
const csvCell=(v:string)=>'"'+v.replace(/"/g,'""')+'"';
export async function resolveSpreadsheetRows(tx:Prisma.TransactionClient,s:DataScope,p:ParsedUpload,identifierScheme:string|null){
 const institutions=await tx.institution.findMany({where:{id:{in:s.schools}},select:{id:true,code:true}});
 const allowed=new Set(institutions.map(i=>i.id));
 const identifiers=identifierScheme?await tx.institutionIdentifier.findMany({where:{source:identifierScheme,externalCode:{in:[...new Set(p.rows.map(r=>r.institutionCode).filter((c):c is string=>typeof c==='string'))]}},take:20001}):[];
 if(identifiers.length>20000)throw new ServiceUnavailableException('Identifier limit');
 const records=p.rows.map(r=>{
  if(!r||typeof r!=='object'||r.kind==='SCHOOL_MASTER'||!Object.hasOwn(kindDomain,r.kind)||kindDomain[r.kind]!==s.domain||!r.payload||typeof r.payload!=='object'||Array.isArray(r.payload)||typeof r.observedAt!=='string')throw new BadRequestException('Invalid parsed row');
  if(p.provenance.template!=='ENVELOPE'&&r.kind!==p.provenance.template)throw new BadRequestException('Unexpected template');
  let institutionId=r.institutionId,periodId=r.periodId;
  if(p.provenance.template!=='ENVELOPE'){
   const time=new Date(r.observedAt);
   const matches=identifierScheme?identifiers.filter(i=>i.externalCode===r.institutionCode&&i.validFrom<=time&&(!i.validUntil||i.validUntil>time)).map(i=>i.institutionId):institutions.filter(i=>i.code===r.institutionCode).map(i=>i.id);
   if(matches.length!==1)throw new NotFoundException('Institution identifier unresolved in selected scope');
   institutionId=matches[0];periodId=s.periodId;
  }else if(identifierScheme)throw new BadRequestException('Source crosswalk requires flat template');
  if(!institutionId||!allowed.has(institutionId)||periodId!==s.periodId)throw new NotFoundException();
  return [institutionId,periodId,r.kind,r.observedAt,canonical(r.payload)].map(csvCell).join(',');
 });
 try{return parseBatchCsv(['institutionId,periodId,kind,observedAt,payload',...records].join('\r\n'));}catch{throw new BadRequestException('Invalid normalized spreadsheet envelope');}
}
