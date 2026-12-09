import {pathwayReferenceValid} from './domain/pathway-reference';
import {Controller,Post,Get,Body,Param,Query,Req,UseGuards,ParseUUIDPipe,Injectable,ConflictException,NotFoundException,ForbiddenException,BadRequestException} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Domain,Prisma} from '@prisma/client';
import {IsUUID,IsEnum,IsString,Length,IsOptional} from 'class-validator';
import {PrismaService} from './prisma.service';
import {ActorRequest,AccessService,AuthGuard} from './auth';
import {kindDomain,validatePayload} from './domain/import-validation';
import {contractErrors} from './domain/source-contract';
import {PublicationRow,digest,factKey,dimensionKey,revisionPlan} from './domain/publication';
class Scope {
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
}
export class CorrectionDto extends Scope {
 @IsUUID() replacementBatchId:string;
 @IsUUID() @IsOptional() factId?:string;
 @IsUUID() @IsOptional() issueId?:string;
 @IsString() @Length(1,500) reason:string;
}
export class RejectDto extends Scope {@IsString() @Length(1,500) reason:string;}
@Injectable()
export class PublicationService {
 constructor(private db:PrismaService,private access:AccessService){}
 private async transaction<T>(actor:string,fn:(tx:Prisma.TransactionClient)=>Promise<T>):Promise<T>{
  // Only disposable owner-role test DB. Do not bypass owner-only RLS on deployed databases.
  if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.KEIC_SYNTHETIC_PUBLICATION!=='true')throw new ForbiddenException('Publication restricted to disposable synthetic testing');
  try{return await this.db.$transaction(async tx=>{
   await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;
   return fn(tx);
  },{isolationLevel:'Serializable',timeout:60000});}
  catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&['P2002','P2034'].includes(e.code))throw new ConflictException('Concurrent publication or revision conflict; reload and retry');throw e;}
 }
 private async batch(tx:Prisma.TransactionClient,actor:string,id:string,q:Scope,permission:string){
  const b=await tx.importBatch.findUnique({where:{id},include:{source:true,contract:true,records:{orderBy:{rowNumber:'asc'}},replacementCorrection:true}});
  if(!b||!b.synthetic||!b.source.code.startsWith('DEMO-')||b.domain!==q.domain||b.purpose!==q.purpose||!b.source.domains.includes(q.domain)||!b.source.allowedPurposes.includes(q.purpose))throw new NotFoundException();
  const scope=await this.access.resolve(actor,q.domain,permission,q.purpose,b.source.sensitivity,tx);
  if(!b.records.length||b.records.some(r=>!scope.institutionIds.includes((r.payload as unknown as PublicationRow).institutionId)))throw new NotFoundException();
  return b;
 }
 private async verify(tx:Prisma.TransactionClient,b:Awaited<ReturnType<PublicationService['batch']>>){
  const now=new Date();
  if(!b.source.enabled||!b.contract.approvedBy||b.contract.validFrom>now||(b.contract.validUntil&&b.contract.validUntil<=now))throw new ConflictException('Source contract no longer approved');
  if(await tx.validationIssue.count({where:{batchId:b.id,state:'OPEN'}}))throw new ConflictException('Unresolved validation issues');
  const keys=new Set<string>();
  for(const raw of b.records){
   const r=raw.payload as unknown as PublicationRow;
   if(digest(r)!==raw.payloadHash||kindDomain[r.kind]!==b.domain||validatePayload(r.kind,r.payload).length||contractErrors(b.contract.schema,r.kind,r.payload).length)throw new ConflictException('Row failed revalidation');
   const period=await tx.academicPeriod.findUnique({where:{id:r.periodId}});const at=new Date(r.observedAt);
   if(!period||!Number.isFinite(+at)||at<period.startsAt||at>=period.endsAt)throw new ConflictException('Invalid reporting period');
   const grade=r.payload.gradeCode??r.payload.originGradeCode;
   if(grade){const g=await tx.gradeReference.findUnique({where:{curriculumId_code:{curriculumId:period.curriculumId,code:String(grade)}}});
    if(!g||(r.payload.level&&g.level!==r.payload.level)||!await tx.institutionLevel.findFirst({where:{institutionId:r.institutionId,level:g.level,validFrom:{lte:at},OR:[{validUntil:null},{validUntil:{gt:at}}]}}))throw new ConflictException('Invalid grade or institution level');}
   if(r.payload.learningAreaCode&&!await tx.learningAreaReference.findUnique({where:{curriculumId_code:{curriculumId:period.curriculumId,code:String(r.payload.learningAreaCode)}}}))throw new ConflictException('Invalid learning area');
   if(r.kind==='PATHWAY'&&!await pathwayReferenceValid(tx,period.curriculumId,r.payload))throw new ConflictException('Invalid pathway combination');
   const key=factKey(r);if(keys.has(key))throw new ConflictException('Duplicate logical fact');keys.add(key);
  }
 }
 async request(actor:string,d:CorrectionDto,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  if(Boolean(d.factId)===Boolean(d.issueId))throw new BadRequestException('Choose exactly one fact or validation issue');
  const replacement=await this.batch(tx,actor,d.replacementBatchId,d,'correction:request');
  if(replacement.submittedBy!==actor||replacement.state!=='VALIDATED'||replacement.records.length!==1||replacement.replacementCorrection)throw new ConflictException('A new validated single-row replacement batch is required');
  await this.verify(tx,replacement);
  const row=replacement.records[0].payload as unknown as PublicationRow;
  if(d.factId){
   const f=await tx.factRevision.findUnique({where:{id:d.factId},include:{snapshot:{include:{batch:true}}}});
   if(!f)throw new NotFoundException();
   await this.batch(tx,actor,f.batchId,d,'correction:request');
   if(f.state!=='PUBLISHED'||f.logicalKey!==factKey(row)||f.snapshot.batch.sourceId!==replacement.sourceId)throw new ConflictException('Correction must retain source and logical identity');
  }else{
   const issue=await tx.validationIssue.findUnique({where:{id:d.issueId},include:{rawRecord:true}});
   if(!issue||!issue.rawRecord||issue.state!=='OPEN')throw new NotFoundException();
   const original=await this.batch(tx,actor,issue.batchId,d,'correction:request');
   const old=issue.rawRecord.payload as unknown as PublicationRow;
   if(original.state!=='REVIEW_REQUIRED'||original.sourceId!==replacement.sourceId||old.institutionId!==row.institutionId||old.periodId!==row.periodId||old.kind!==row.kind)throw new ConflictException('Replacement must retain institution, period, source and kind');
  }
  const c=await tx.correctionRequest.create({data:{factId:d.factId,issueId:d.issueId,replacementBatchId:replacement.id,requestedBy:actor,reason:d.reason,proposedChange:{replacementBatchId:replacement.id,payloadHash:replacement.records[0].payloadHash}}});
  await tx.auditEvent.create({data:{actor,action:'correction.requested',target:c.id,detail:{replacementBatchId:replacement.id}}});
  return {id:c.id,state:c.state};
 };return existingTx?work(existingTx):this.transaction(actor,work);}
 async approve(actor:string,id:string,q:Scope,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  const b=await this.batch(tx,actor,id,q,'import:approve');
  if(b.submittedBy===actor)throw new ForbiddenException('Independent reviewer required');
  if(b.state!=='VALIDATED'||(b.replacementCorrection&&b.replacementCorrection.state!=='OPEN'))throw new ConflictException('Batch cannot be approved');
  await this.verify(tx,b);
  if(b.replacementCorrection){
   const c=b.replacementCorrection;
   if(c.requestedBy===actor)throw new ForbiddenException();
   const original=c.factId?await tx.factRevision.findUnique({where:{id:c.factId}}):await tx.validationIssue.findUnique({where:{id:c.issueId!}});
   if(!original)throw new NotFoundException();
   await this.batch(tx,actor,original.batchId,q,'correction:review');
  }
  await tx.importBatch.update({where:{id},data:{state:'APPROVED',approvedBy:actor,approvedAt:new Date()}});
  await tx.auditEvent.create({data:{actor,action:'import.approved',target:id,detail:{}}});return {id,state:'APPROVED'};
 };return existingTx?work(existingTx):this.transaction(actor,work);}
 async reject(actor:string,id:string,d:RejectDto,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  const b=await this.batch(tx,actor,id,d,'import:approve');
  if(b.submittedBy===actor)throw new ForbiddenException();
  if(!['VALIDATED','REVIEW_REQUIRED','APPROVED'].includes(b.state))throw new ConflictException('Batch cannot be rejected');
  await tx.importBatch.update({where:{id},data:{state:'REJECTED'}});
  if(b.replacementCorrection)await tx.correctionRequest.update({where:{id:b.replacementCorrection.id},data:{state:'REJECTED',decidedBy:actor,decidedAt:new Date(),decisionReason:d.reason}});
  await tx.auditEvent.create({data:{actor,action:'import.rejected',target:id,detail:{reason:d.reason}}});return {id,state:'REJECTED'};
 };return existingTx?work(existingTx):this.transaction(actor,work);}
 async publish(actor:string,id:string,q:Scope,existingTx?:Prisma.TransactionClient){const work=async(tx:Prisma.TransactionClient)=>{
  const b=await this.batch(tx,actor,id,q,'import:publish');
  if(b.state!=='APPROVED'||!b.approvedBy||b.approvedBy===b.submittedBy||b.submittedBy===actor)throw new ConflictException('Independent approval required');
  await this.batch(tx,b.approvedBy,id,q,'import:approve'); // approval must still be authorised
  await this.verify(tx,b);
  const c=b.replacementCorrection;
  if(c){
   if(c.state!=='OPEN'||b.records.length!==1)throw new ConflictException('Invalid correction state');
   const original=c.factId?await tx.factRevision.findUnique({where:{id:c.factId}}):await tx.validationIssue.findUnique({where:{id:c.issueId!}});
   if(!original)throw new NotFoundException();
   await this.batch(tx,actor,original.batchId,q,'correction:review');
   await this.batch(tx,b.approvedBy,original.batchId,q,'correction:review');
  }
  const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
  const pub=await tx.dataPublication.create({data:{version:(latest?.version??0)+1,publishedBy:actor,synthetic:true}});
  // Snapshot manifest carries unchanged entries forward. No unrestricted manifest read endpoint.
  const changedKeys=b.records.map(raw=>factKey(raw.payload as unknown as PublicationRow));
  if(latest)await tx.$executeRaw`INSERT INTO "PublicationEntry" ("publicationId","logicalKey","factId") SELECT ${pub.id},"logicalKey","factId" FROM "PublicationEntry" WHERE "publicationId"=${latest.id} AND "logicalKey" NOT IN (${Prisma.join(changedKeys)})`;
  for(const raw of b.records){
   const row=raw.payload as unknown as PublicationRow;const key=factKey(row);
   const old=latest?await tx.publicationEntry.findUnique({where:{publicationId_logicalKey:{publicationId:latest.id,logicalKey:key}},include:{fact:{include:{snapshot:{include:{batch:true}}}}}}):null;
   let plan;try{plan=revisionPlan(old?{id:old.fact.id,revision:old.fact.revision,sourceId:old.fact.snapshot.batch.sourceId}:null,b.sourceId,c?.factId??null);}catch{throw new ConflictException('Conflicting fact or stale correction; explicit current same-source correction required');}
   const snapshot=await tx.governedSnapshot.create({data:{batchId:id,externalRef:raw.id,observedAt:new Date(row.observedAt),state:'PUBLISHED',transformVersion:'E07-v1'}});
   const fact=await tx.factRevision.create({data:{logicalKey:key,revision:plan.revision,supersedesId:plan.supersedesId,domain:b.domain,institutionId:row.institutionId,periodId:row.periodId,batchId:id,snapshotId:snapshot.id,rawRecordId:raw.id,dimensionKey:dimensionKey(row),state:'PUBLISHED',...this.typed(row)}});
   await tx.publicationEntry.create({data:{publicationId:pub.id,logicalKey:key,factId:fact.id}});
  }
  if(c){
   await tx.correctionRequest.update({where:{id:c.id},data:{state:'RESOLVED',decidedBy:b.approvedBy,decidedAt:new Date(),decisionReason:'Approved replacement published'}});
   if(c.issueId){
    const issue=await tx.validationIssue.findUniqueOrThrow({where:{id:c.issueId}});
    if(issue.state!=='OPEN')throw new ConflictException('Issue no longer open');
    await tx.validationIssue.update({where:{id:issue.id},data:{state:'RESOLVED',resolvedBy:b.approvedBy,resolvedAt:new Date(),resolution:'Replacement published: '+id}});
   }
  }
  await tx.importBatch.update({where:{id},data:{state:'PUBLISHED'}});
  await tx.auditEvent.create({data:{actor,action:'snapshot.published',target:pub.id,detail:{batchId:id,version:pub.version,rows:b.records.length}}});
  await tx.outboxEvent.create({data:{eventType:'snapshot.published',aggregateType:'DataPublication',aggregateId:pub.id,aggregateVersion:pub.version,payload:{publicationId:pub.id,batchId:id,domain:b.domain,synthetic:true}}});
  return {id,state:'PUBLISHED',publicationId:pub.id,version:pub.version,rows:b.records.length};
 };return existingTx?work(existingTx):this.transaction(actor,work);}
 private typed(row:PublicationRow):Partial<Prisma.FactRevisionUncheckedCreateInput>{
  // Payload is closed-schema validated before this mapping; no arbitrary keys accepted.
  const p=row.payload;
  switch(row.kind){
   case 'ENROLMENT':return {enrolment:{create:p as unknown as Prisma.EnrolmentFactUncheckedCreateWithoutFactInput}};
   case 'ATTENDANCE':return {attendance:{create:p as unknown as Prisma.AttendanceFactUncheckedCreateWithoutFactInput}};
   case 'TRANSITION':return {transition:{create:p as unknown as Prisma.TransitionFactUncheckedCreateWithoutFactInput}};
   case 'WORKFORCE':return {workforce:{create:p as unknown as Prisma.WorkforceFactUncheckedCreateWithoutFactInput}};
   case 'COMPETENCY':return {competency:{create:p as unknown as Prisma.CompetencyFactUncheckedCreateWithoutFactInput}};
   case 'FACILITY':return {facility:{create:p as unknown as Prisma.FacilityFactUncheckedCreateWithoutFactInput}};
   case 'ICT_ASSET':return {ict:{create:p as unknown as Prisma.ICTAssetFactUncheckedCreateWithoutFactInput}};
   case 'INCLUSION':return {inclusion:{create:p as unknown as Prisma.InclusionFactUncheckedCreateWithoutFactInput}};
   case 'INCLUSION_ACCESS':return {inclusionAccess:{create:p as unknown as Prisma.InclusionAccessFactUncheckedCreateWithoutFactInput}};
   case 'INCLUSION_DEVICE':return {inclusionDevice:{create:p as unknown as Prisma.InclusionDeviceFactUncheckedCreateWithoutFactInput}};
   case 'INCLUSION_STAFF':return {inclusionStaff:{create:p as unknown as Prisma.InclusionStaffFactUncheckedCreateWithoutFactInput}};
   case 'PATHWAY':return {pathway:{create:p as unknown as Prisma.PathwayFactUncheckedCreateWithoutFactInput}};
   case 'CONNECTIVITY':return {connectivity:{create:p as unknown as Prisma.ConnectivityFactUncheckedCreateWithoutFactInput}};
  }
 }
}
@ApiTags('publication') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller()
export class PublicationController{
 constructor(private service:PublicationService){}
 @Post('corrections') request(@Req() r:ActorRequest,@Body() d:CorrectionDto){return this.service.request(r.actor,d);}
 @Post('imports/:id/approve') approve(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Scope){return this.service.approve(r.actor,id,q);}
 @Post('imports/:id/reject') reject(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() d:RejectDto){return this.service.reject(r.actor,id,d);}
 @Post('imports/:id/publish') publish(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Scope){return this.service.publish(r.actor,id,q);}
}
