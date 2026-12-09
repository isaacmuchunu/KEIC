import {pathwayReferenceValid} from './domain/pathway-reference';
import {Controller,Post,Get,Body,Param,Query,Req,UseGuards,ParseUUIDPipe,Injectable,ConflictException,NotFoundException,ForbiddenException,BadRequestException} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Domain,Prisma} from '@prisma/client';
import {IsUUID,IsEnum,IsString,Length,IsArray,ArrayMinSize,ArrayMaxSize,ValidateNested,IsObject,IsIn,IsISO8601} from 'class-validator';
import {Type} from 'class-transformer';
import {createHash} from 'node:crypto';
import {PrismaService} from './prisma.service';
import {ActorRequest,AccessService,AuthGuard} from './auth';
import {contractErrors} from './domain/source-contract';
import type {UploadProvenance} from './spreadsheet-intake';
import {parseBatchCsv} from './domain/csv';
import {Kind,kindDomain,validatePayload,canonical,dimensions} from './domain/import-validation';
function contractAllows(schema:unknown,kind:Kind):boolean {if(!schema||typeof schema!=='object'||Array.isArray(schema))return false;const kinds=(schema as {kinds?:unknown}).kinds;return Array.isArray(kinds)&&kinds.every(k=>typeof k==='string'&&Object.hasOwn(kindDomain,k))&&kinds.includes(kind);}
const hash=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
class ImportRow {
 @IsUUID() institutionId:string;
 @IsUUID() periodId:string;
 @IsIn(Object.keys(kindDomain)) kind:Kind;
 @IsISO8601({strict:true}) observedAt:string;
 @IsObject() payload:Record<string,unknown>;
}
export class CreateBatch {
 @IsUUID() sourceId:string;
 @IsUUID() contractId:string;
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
 @IsString() @Length(8,120) idempotencyKey:string;
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({each:true}) @Type(()=>ImportRow) rows:ImportRow[];
}
export class CsvBatch {
 @IsUUID() sourceId:string;
 @IsUUID() contractId:string;
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
 @IsString() @Length(8,120) idempotencyKey:string;
 @IsString() @Length(1,180000) csv:string;
}
export class BatchQuery {
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
}
@Injectable()
export class IngestionService {
 constructor(private db:PrismaService,private access:AccessService){}
 private async authorize(actor:string,q:BatchQuery,id:string,permission:string,tx:Prisma.TransactionClient){
 const batch=await tx.importBatch.findUnique({where:{id},include:{source:true,contract:true}});
 if(process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.NODE_ENV==='production'||!batch||batch.domain!==q.domain||batch.purpose!==q.purpose||!batch.synthetic||!batch.source.domains.includes(q.domain)||!batch.source.allowedPurposes.includes(q.purpose))throw new NotFoundException();
 const scope=await this.access.resolve(actor,q.domain,permission,q.purpose,batch.source.sensitivity,tx);
 const records=await tx.rawImportRecord.findMany({where:{batchId:id},select:{payload:true}});
 for(const row of records){const p=row.payload as unknown as ImportRow;if(!scope.institutionIds.includes(p.institutionId))throw new NotFoundException();}
 return batch;
 }
 async create(actor:string,d:CreateBatch,existingTx?:Prisma.TransactionClient,upload?:UploadProvenance,selectedAssignmentId?:string){
 const client=existingTx??this.db;
 const source=await client.dataSource.findUnique({where:{id:d.sourceId}});
 if(!source||!source.enabled||!source.domains.includes(d.domain)||!source.allowedPurposes.includes(d.purpose))throw new ForbiddenException();
 // Governed source submissions must use the selected workspace assignment, never a union of roles.
 if(source.intakeChannel!=='LEGACY_SYNTHETIC'){
  if(!existingTx||!selectedAssignmentId)throw new ForbiddenException('Use the authorised workspace submission route');
  const now=new Date(),a=await client.roleAssignment.findFirst({where:{id:selectedAssignmentId,principalId:actor,principal:{active:true},revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],role:{permissions:{some:{permission:{code:'import:create'}}}},entitlements:{some:{domain:d.domain,purpose:d.purpose,sensitivity:source.sensitivity}}},include:{organisation:true,role:true,receivedDelegations:true}});
  if(!a||a.role.organisationId!==a.organisationId||a.authorityScheme!=='DEMO'||a.receivedDelegations.length||a.organisation.code!==source.submitterOrgCode||source.intakeChannel==='HOI'&&(!a.institutionId||a.jurisdictionId||d.rows.some(r=>r.institutionId!==a.institutionId))||source.intakeChannel==='AGENCY'&&(!a.jurisdictionId||a.institutionId)||!['HOI','AGENCY'].includes(source.intakeChannel))throw new ForbiddenException('Source submission authority required');
 }
 // Prototype only: synthetic sources explicitly marked by code.
 if(process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.NODE_ENV==='production'||!source.code.startsWith('DEMO-'))throw new ForbiddenException('Only synthetic sources enabled');
 const scope=await this.access.resolve(actor,d.domain,'import:create',d.purpose,source.sensitivity,client);
 const contract=await client.sourceContract.findUnique({where:{id:d.contractId}});
 const now=new Date();
 if(!contract||contract.sourceId!==source.id||!contract.approvedBy||contract.validFrom>now||(contract.validUntil&&contract.validUntil<=now))throw new BadRequestException('Invalid source contract');
 if(d.rows.length<1||d.rows.length>500)throw new BadRequestException('Invalid batch size');
 if(d.rows.some(row=>!scope.institutionIds.includes(row.institutionId)))throw new ForbiddenException();
 // Allowlisted payload fields prevent arbitrary personal data in this prototype.
 if(d.rows.some(row=>!contractAllows(contract.schema,row.kind)||kindDomain[row.kind]!==d.domain||validatePayload(row.kind,row.payload).includes('UNKNOWN_FIELD')))throw new BadRequestException('Invalid domain or payload field');
 const artifactHash=hash(d.rows);
 try {
 const work=async(tx:Prisma.TransactionClient)=>{
 await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;
 const existing=await tx.importBatch.findUnique({where:{sourceId_idempotencyKey:{sourceId:d.sourceId,idempotencyKey:d.idempotencyKey}}});
 if(existing){if(existing.artifactHash!==artifactHash||existing.submittedBy!==actor||existing.domain!==d.domain||existing.purpose!==d.purpose||existing.contractId!==d.contractId||existing.uploadHash!==(upload?.sha256??null)||existing.uploadFormat!==(upload?.format??null)||existing.uploadTemplate!==(upload?.template??null)||existing.parserVersion!==(upload?.parserVersion??null))throw new ConflictException('Idempotency key conflict');return {id:existing.id,state:existing.state,replayed:true};}
 const batch=await tx.importBatch.create({data:{sourceId:d.sourceId,contractId:d.contractId,idempotencyKey:d.idempotencyKey,artifactHash,artifactRef:'inline-json:'+artifactHash,...(upload?{uploadHash:upload.sha256,uploadFormat:upload.format,uploadTemplate:upload.template,parserVersion:upload.parserVersion}:{}),synthetic:true,submittedBy:actor,domain:d.domain,purpose:d.purpose}});
 await tx.rawImportRecord.createMany({data:d.rows.map((row,i)=>({batchId:batch.id,rowNumber:i+1,payload:JSON.parse(canonical(row)) as Prisma.InputJsonValue,payloadHash:hash(row)}))});
 await tx.auditEvent.create({data:{actor,action:'import.received',target:batch.id,detail:{count:d.rows.length,domain:d.domain,purpose:d.purpose,...(upload?{uploadHash:upload.sha256,uploadFormat:upload.format,uploadTemplate:upload.template,parserVersion:upload.parserVersion}:{}),...(selectedAssignmentId?{assignmentId:selectedAssignmentId}:{})}}});
 return {id:batch.id,state:batch.state,replayed:false};
 };return existingTx?work(existingTx):await this.db.$transaction(work);
 }catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002')throw new ConflictException('Concurrent import; retry with same key');throw e;}
 }
 async status(actor:string,q:BatchQuery,id:string){
 return this.db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;
 const batch=await this.authorize(actor,q,id,'import:read',tx);
 await tx.auditEvent.create({data:{actor,action:'import.read',target:id,detail:{purpose:q.purpose,domain:q.domain}}});
 return {id:batch.id,state:batch.state,createdAt:batch.createdAt,synthetic:true,issues:await tx.validationIssue.findMany({where:{batchId:id},select:{id:true,rawRecordId:true,reasonCode:true,severity:true,state:true},take:500})};
 });
 }
 async validate(actor:string,q:BatchQuery,id:string,existingTx?:Prisma.TransactionClient){
 const work=async(tx:Prisma.TransactionClient)=>{
 await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;
 const batch=await this.authorize(actor,q,id,'import:validate',tx);
 if(!batch.source.enabled||!batch.contract.approvedBy||batch.contract.validFrom>new Date()||(batch.contract.validUntil&&batch.contract.validUntil<=new Date()))throw new ForbiddenException();
 const changed=await tx.importBatch.updateMany({where:{id,state:'RECEIVED'},data:{state:'VALIDATING'}});
 if(changed.count!==1)throw new ConflictException('Batch cannot be validated in current state');
 const rows=await tx.rawImportRecord.findMany({where:{batchId:id},orderBy:{rowNumber:'asc'}});
 const seen=new Set<string>();let invalid=0;
 for(const raw of rows){
 const row=raw.payload as unknown as ImportRow;
 const errors=validatePayload(row.kind,row.payload);
 const period=await tx.academicPeriod.findUnique({where:{id:row.periodId}});
 const observed=new Date(row.observedAt);
 if(!period||!Number.isFinite(+observed)||observed<period.startsAt||observed>=period.endsAt)errors.push('INVALID_PERIOD');
 if(kindDomain[row.kind]!==q.domain)errors.push('DOMAIN_MISMATCH');
 errors.push(...contractErrors(batch.contract.schema,row.kind,row.payload));
 const grade=row.payload.gradeCode??row.payload.originGradeCode;
 if(period&&grade){
 const ref=await tx.gradeReference.findUnique({where:{curriculumId_code:{curriculumId:period.curriculumId,code:String(grade)}}});
 if(!ref||(row.payload.level&&ref.level!==row.payload.level))errors.push('INVALID_GRADE');
 else if(!await tx.institutionLevel.findFirst({where:{institutionId:row.institutionId,level:ref.level,validFrom:{lte:observed},OR:[{validUntil:null},{validUntil:{gt:observed}}]}}))errors.push('LEVEL_NOT_OFFERED');
 }
 if(period&&row.payload.learningAreaCode&&!await tx.learningAreaReference.findUnique({where:{curriculumId_code:{curriculumId:period.curriculumId,code:String(row.payload.learningAreaCode)}}}))errors.push('INVALID_LEARNING_AREA');
 if(row.kind==='PATHWAY'&&(!period||!await pathwayReferenceValid(tx,period.curriculumId,row.payload)))errors.push('INVALID_PATHWAY_COMBINATION');
 const logicalKey=hash({institution:row.institutionId,period:row.periodId,kind:row.kind,dimensions:dimensions(row.kind,row.payload)});
 if(seen.has(logicalKey))errors.push('DUPLICATE_FACT');seen.add(logicalKey);
 if(errors.length){invalid++;await tx.validationIssue.createMany({data:[...new Set(errors)].map(reasonCode=>({batchId:id,rawRecordId:raw.id,ruleCode:'CORE_VALIDATION',ruleVersion:1,reasonCode,severity:'HIGH'}))});}
 }
 const state=invalid?'REVIEW_REQUIRED':'VALIDATED';
 await tx.importBatch.update({where:{id},data:{state}});
 await tx.auditEvent.create({data:{actor,action:'import.validated',target:id,detail:{total:rows.length,invalid,state}}});
 // E07 owns fact creation, correction/revision and publication. Validation never publishes.
 return {id,state,total:rows.length,invalid,valid:rows.length-invalid};
 };return existingTx?work(existingTx):this.db.$transaction(work,{timeout:30000});
 }
}
@ApiTags('imports') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('imports')
export class IngestionController {
 constructor(private service:IngestionService){}
 @Post() create(@Req() r:ActorRequest,@Body() d:CreateBatch){return this.service.create(r.actor,d);}
 @Post('csv') csv(@Req() r:ActorRequest,@Body() d:CsvBatch){
 let rows:ImportRow[];
 try{rows=parseBatchCsv(d.csv) as ImportRow[];}catch{throw new BadRequestException('Invalid CSV format');}
 const {csv,...metadata}=d;return this.service.create(r.actor,{...metadata,rows});
 }
 @Get(':id') status(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Query() q:BatchQuery){return this.service.status(r.actor,q,id);}
 @Post(':id/validate') validate(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:BatchQuery){return this.service.validate(r.actor,q,id);}
}
