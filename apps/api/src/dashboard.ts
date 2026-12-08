import {Controller,Post,Body,Req,UseGuards,Injectable,BadRequestException,ForbiddenException} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Prisma,Domain,AcademicPeriod} from '@prisma/client';
import {IsUUID,IsString,Length,IsInt,Min,Max,IsEnum,IsIn,IsOptional,IsBoolean,IsArray,ArrayMinSize,ArrayMaxSize,ValidateNested} from 'class-validator';
import {Type} from 'class-transformer';
import {AuthGuard,ActorRequest} from './auth';
import {PrismaService} from './prisma.service';
import {GeographicIntelligenceService,GeographicQuery} from './geographic-intelligence';
import {peerDistribution} from './domain/benchmark';
import {change} from './domain/cross-domain';
import {RiskPriorityService} from './risk-priority';
import {metric} from './domain/analytics';
class Layer{
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) metric:string;
 @IsOptional() @IsString() @Length(2,2000) dimensions?:string;
}
class Overview{
 @IsOptional() @IsBoolean() includePriority?:boolean;
 @IsUUID() rootId:string;
 @IsUUID() periodId:string;
 @IsString() @Length(1,80) purpose:string;
 @IsInt() @Min(1) @Max(2147483647) publicationVersion:number;
 @IsIn(['REGION','COUNTY','SUBCOUNTY','INSTITUTION']) groupBy:GeographicQuery['groupBy'];
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5) @ValidateNested({each:true}) @Type(()=>Layer) layers:Layer[];
}
class Point{
 @IsUUID() periodId:string;
 @IsInt() @Min(1) @Max(2147483647) publicationVersion:number;
}
class Trend extends GeographicQuery{
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(8) @ValidateNested({each:true}) @Type(()=>Point) points:Point[];
}
@Injectable()
export class DashboardService{
 constructor(private db:PrismaService,private geo:GeographicIntelligenceService,private priority:RiskPriorityService){}
 private async run<T>(actor:string,fn:(tx:Prisma.TransactionClient)=>Promise<T>){
  if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.KEIC_SYNTHETIC_PUBLICATION!=='true')throw new ForbiddenException('Synthetic dashboards only');
  return this.db.$transaction(async tx=>{await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;return fn(tx);},{isolationLevel:'RepeatableRead',timeout:60000});
 }
 async overview(actor:string,q:Overview){return this.run(actor,async tx=>{
  if(!q.layers.length||q.layers.length>5||new Set(q.layers.map(l=>l.domain)).size!==q.layers.length)throw new BadRequestException('Select one to five distinct domains');
  // All requested layers must be authorised; no cross-agency privilege synthesis.
  const layers=[];
  for(const layer of q.layers){const {layers:_,includePriority:__,...scope}=q;layers.push(await this.geo.evaluate(actor,{...scope,...layer},tx));}
  const prioritySignals=q.includePriority?{status:'AVAILABLE',domains:await Promise.all(q.layers.map(l=>this.priority.read(actor,{rootId:q.rootId,periodId:q.periodId,domain:l.domain,purpose:q.purpose,limit:25},tx)))}:{status:'NOT_REQUESTED',items:[]};
  return {root:layers[0].root,periodId:q.periodId,publicationVersion:q.publicationVersion,groupBy:q.groupBy,synthetic:true,kpis:layers.map(l=>({domain:metric(l.metric)!.domain,metric:l.metric,statistics:l.total,eligibility:l.eligibility})),layers,prioritySignals,workspaceLinks:{freshness:'/intelligence/freshness',interventions:'E11'}};
 });}
 async trend(actor:string,q:Trend){return this.run(actor,async tx=>{
  const {points,...base}=q;
  if(points.length>8||points.some(p=>p.publicationVersion>q.publicationVersion||(p.periodId===q.periodId&&p.publicationVersion===q.publicationVersion))||new Set(points.map(p=>p.periodId+':'+p.publicationVersion)).size!==points.length)throw new BadRequestException('Invalid trend points');
  type Report=Awaited<ReturnType<GeographicIntelligenceService['evaluate']>>;
  const results:{period:AcademicPeriod;publicationVersion:number;statistics:Report['total'];eligibility:Report['eligibility'];support:{id:string;expected:number;reporting:number}[]}[]=[];
  for(const p of [...points,{periodId:q.periodId,publicationVersion:q.publicationVersion}]){
   const r=await this.geo.evaluate(actor,{...base,...p},tx);
   const period=await tx.academicPeriod.findUniqueOrThrow({where:{id:p.periodId}});
   results.push({period,publicationVersion:p.publicationVersion,statistics:r.total,eligibility:r.eligibility,support:r.items.map(i=>({id:i.id,expected:i.statistics.expectedInstitutions,reporting:i.statistics.reportingInstitutions}))});
  }
  results.sort((a,b)=>+a.period.startsAt-+b.period.startsAt||a.publicationVersion-b.publicationVersion);
  const m=metric(q.metric)!;
  const pointsOut=results.map((p,i)=>{
   const prior=results[i-1];
   // Geographic counts alone cannot establish matched school cohorts across periods.
   // Do not claim period-on-period change from coincidentally identical aggregate counts.
   const compatible=prior&&prior.period.id===p.period.id&&JSON.stringify(prior.support)===JSON.stringify(p.support);
   return {periodId:p.period.id,periodCode:p.period.code,publicationVersion:p.publicationVersion,statistics:p.statistics,eligibility:p.eligibility,revisionChange:compatible?change(prior.statistics,p.statistics,m.operation==='RATIO'||m.operation==='CONNECTED'?m.scale??1:undefined):null,comparisonNote:compatible?'DESCRIPTIVE_REVISION_CHANGE':'NO_CERTIFIED_MATCHED_COHORT'};
  });
  return {metric:q.metric,metricVersion:m.version,synthetic:true,points:pointsOut};
 });}
 async benchmark(actor:string,q:GeographicQuery){return this.run(actor,async tx=>{
  if(q.groupBy!=='INSTITUTION')throw new BadRequestException('Institution peer comparison requires institution grouping');
  const report=await this.geo.evaluate(actor,q,tx);
  return {metric:q.metric,periodId:q.periodId,publicationVersion:q.publicationVersion,synthetic:true,comparison:'OBSERVED_VALUE_NOT_PERFORMANCE_RANK',cohort:'Same requested geographic scope and metric dimensions; institutional reporting only',...peerDistribution(report.items)};
 });}
}
@ApiTags('dashboards') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('dashboards')
export class DashboardController{
 constructor(private service:DashboardService){}
 @Post('overview') overview(@Req() r:ActorRequest,@Body() q:Overview){return this.service.overview(r.actor,q);}
 @Post('trends') trends(@Req() r:ActorRequest,@Body() q:Trend){return this.service.trend(r.actor,q);}
 @Post('benchmark') benchmark(@Req() r:ActorRequest,@Body() q:GeographicQuery){return this.service.benchmark(r.actor,q);}
}
