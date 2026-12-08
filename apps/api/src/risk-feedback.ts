import {Controller,Post,Get,Body,Query,Req,Param,UseGuards,Injectable,NotFoundException,ForbiddenException,ConflictException,BadRequestException,ParseUUIDPipe,ServiceUnavailableException} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {RiskFeedbackLabel,Prisma} from '@prisma/client';
import {IsEnum,IsString,Length} from 'class-validator';
import {AuthGuard,ActorRequest} from './auth';
import {RiskService,RiskScope} from './risk';
import {reviewedMetrics} from './domain/feedback';
class Review extends RiskScope{
 @IsEnum(RiskFeedbackLabel) label:RiskFeedbackLabel;
 @IsString() @Length(5,500) rationale:string;
 @IsString() @Length(3,150) evidenceRef:string;
}
@Injectable()
export class RiskFeedbackService{
 constructor(private risk:RiskService){}
 private where(q:RiskScope):Prisma.RiskEvaluationWhereInput{return {result:{in:['BREACH','CLEAR']},ruleVersion:{rule:{domain:q.domain,purpose:q.purpose,scopeKey:'INSTITUTION:'+q.institutionId,code:{startsWith:'DEMO-RISK-'}}},indicator:{institutionId:q.institutionId,purpose:q.purpose,publication:{synthetic:true},period:{code:{startsWith:'DEMO-'}}}};}
 async review(actor:string,id:string,q:Review){return this.risk.run(actor,async tx=>{
  await this.risk.authorise(tx,actor,q,'risk:feedback:review');
  const e=await tx.riskEvaluation.findFirst({where:{id,...this.where(q)},include:{riskCase:true,feedback:true}});
  if(!e)throw new NotFoundException();
  if(e.evaluatedBy==='UNRESOLVED'||e.evaluatedBy===actor||e.riskCase?.ownerId===actor)throw new ForbiddenException('Independent evaluation reviewer required');
  if(e.feedback)throw new ConflictException('Evaluation already reviewed');
  if(q.rationale.trim().length<5||q.evidenceRef.trim().length<3)throw new BadRequestException('Evidence and rationale required');
  const feedback=await tx.riskEvaluationFeedback.create({data:{evaluationId:e.id,reviewerId:actor,label:q.label,rationale:q.rationale,evidenceRef:q.evidenceRef}});
  await tx.auditEvent.create({data:{actor,action:'risk.feedback.recorded',target:e.id,detail:{feedbackId:feedback.id,label:q.label}}});
  return {id:feedback.id,label:feedback.label,synthetic:true};
 });}
 async metrics(actor:string,q:RiskScope){return this.risk.run(actor,async tx=>{
  await this.risk.authorise(tx,actor,q,'risk:feedback:read');
  const where=this.where(q);
  const rows=await tx.riskEvaluation.findMany({where:{...where,feedback:{isNot:null}},select:{result:true,feedback:{select:{label:true}}},take:10001});
  if(rows.length>10000)throw new ServiceUnavailableException('Feedback limit');
  const total=await tx.riskEvaluation.count({where});
  await tx.auditEvent.create({data:{actor,action:'risk.feedback.read',target:q.institutionId,detail:{domain:q.domain,purpose:q.purpose,reviewed:rows.length}}});
  return {...reviewedMetrics(rows.map(r=>({result:r.result,label:r.feedback!.label}))),reviewed:rows.length,eligibleEvaluations:total,reviewCoverage:total?rows.length/total:null,synthetic:true};
 });}
}
@ApiTags('risk-feedback') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('risk')
export class RiskFeedbackController{
 constructor(private service:RiskFeedbackService){}
 @Post('evaluations/:id/feedback') review(@Req() r:ActorRequest,@Param('id',ParseUUIDPipe) id:string,@Body() q:Review){return this.service.review(r.actor,id,q);}
 @Get('feedback/metrics') metrics(@Req() r:ActorRequest,@Query() q:RiskScope){return this.service.metrics(r.actor,q);}
}
