import {Controller,Get,Query,Param,Req,UseGuards,Injectable,ForbiddenException,NotFoundException,BadRequestException,ServiceUnavailableException,ParseUUIDPipe} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {Domain,Prisma,Tier} from '@prisma/client';
import {IsUUID,IsEnum,IsString,Length,IsInt,Min,Max,IsOptional,IsIn} from 'class-validator';
import {Type} from 'class-transformer';
import {AuthGuard,ActorRequest} from './auth';
import {PrismaService} from './prisma.service';
import {calculate,metric,validateFilters,Filters} from './domain/analytics';
import {factInclude,toFact} from './intelligence';
import {partition,topology,summarize,polygonGeometry,mapLegend} from './domain/geographic';
export class GeographicQuery{
 @IsUUID() rootId:string;
 @IsUUID() periodId:string;
 @IsEnum(Domain) domain:Domain;
 @IsString() @Length(1,80) purpose:string;
 @IsString() @Length(1,80) metric:string;
 @Type(()=>Number) @IsInt() @Min(1) @Max(2147483647) publicationVersion:number;
 @IsOptional() @IsString() @Length(2,2000) dimensions?:string;
 @IsOptional() @IsIn(['FULL','NONE']) geometryMode?:'FULL'|'NONE';
 @IsIn(['REGION','COUNTY','SUBCOUNTY','INSTITUTION']) groupBy:Tier;
}
const tierOrder:Record<Tier,number>={NATIONAL:0,REGION:1,COUNTY:2,SUBCOUNTY:3,INSTITUTION:4};
@Injectable()
export class GeographicIntelligenceService{
 constructor(private db:PrismaService){}
 async evaluate(actor:string,q:GeographicQuery,existingTx?:Prisma.TransactionClient){
  if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.KEIC_SYNTHETIC_PUBLICATION!=='true')throw new ForbiddenException('Synthetic geography only');
  const m=metric(q.metric);if(!m||m.domain!==q.domain)throw new NotFoundException();
  let filters:Filters={};
  try{if(q.dimensions){const p=JSON.parse(q.dimensions);if(!p||Array.isArray(p)||typeof p!=='object')throw Error();filters=p;}validateFilters(m,filters);}catch{throw new BadRequestException('Invalid metric dimensions');}
  const work=async (tx:Prisma.TransactionClient)=>{
   await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;
   const now=new Date();
   const root=await tx.jurisdiction.findUnique({where:{id:q.rootId}});
   const period=await tx.academicPeriod.findUnique({where:{id:q.periodId}});
   const publication=await tx.dataPublication.findUnique({where:{version:q.publicationVersion}});
   if(!root?.code.startsWith('DEMO-')||!period?.code.startsWith('DEMO-')||!publication?.synthetic)throw new NotFoundException();
   if(!Object.hasOwn(tierOrder,q.groupBy)||tierOrder[q.groupBy]<=tierOrder[root.tier])throw new BadRequestException('Invalid geographic drill level');
   // An entire scoped geographic assignment is necessary. Never synthesize a national entitlement from school grants.
   const assignments=await tx.roleAssignment.findMany({where:{principalId:actor,principal:{active:true},institutionId:null,jurisdictionId:{not:null},authorityScheme:'DEMO',revokedAt:null,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}],role:{permissions:{some:{permission:{code:'indicator:geographic:read'}}}},entitlements:{some:{domain:q.domain,purpose:q.purpose,sensitivity:'INTERNAL'}}},include:{organisation:true,role:true,receivedDelegations:true}});
   const valid=assignments.filter(a=>a.organisation.code.startsWith('DEMO-')&&a.role.organisationId===a.organisationId&&!a.receivedDelegations.length);
   if(!valid.length)throw new NotFoundException();
   const links=await tx.jurisdictionRelationship.findMany({where:{authorityScheme:'DEMO',OR:[{validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},{validFrom:{lt:period.endsAt},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]}]},take:20001});
   if(links.length>20000)throw new ServiceUnavailableException('Topology limit');
   const current=links.filter(l=>l.validFrom<=now&&(!l.validUntil||l.validUntil>now));
   const historical=links.filter(l=>l.validFrom<period.endsAt&&(!l.validUntil||l.validUntil>period.startsAt));
   const ct=topology(current);
   if(!valid.some(a=>ct.descendants(a.jurisdictionId!).has(root.id)))throw new NotFoundException();
   // Pilot policy: only stable geographic paths across entire period and current day.
   // Changes are explicitly withheld rather than using legacy parent or ambiguous historical authority.
   const stable=historical.filter(l=>l.validFrom<=period.startsAt&&(!l.validUntil||l.validUntil>=period.endsAt));
   const ht=topology(stable);
   const samePath=(id:string)=>{let p:string|undefined=id;while(p){if(ct.parents.get(p)!==ht.parents.get(p))return false;p=ct.parents.get(p);}return true;};
   if(!samePath(root.id)||!valid.some(a=>ct.descendants(a.jurisdictionId!).has(root.id)&&ht.descendants(a.jurisdictionId!).has(root.id)&&samePath(a.jurisdictionId!)))throw new NotFoundException();
   const cur=ct.descendants(root.id),hist=ht.descendants(root.id);
   if(cur.size!==hist.size||[...cur].some(id=>!hist.has(id)||!samePath(id))||historical.some(l=>(cur.has(l.parentId)||cur.has(l.childId))&&!stable.some(s=>s.id===l.id)))throw new ServiceUnavailableException('Changing educational jurisdiction; historical policy required');
   const registry=await tx.jurisdiction.findMany({where:{id:{in:[...cur]}},select:{id:true,code:true,name:true,tier:true},orderBy:[{name:'asc'},{id:'asc'}]});
   if(registry.some(j=>!j.code.startsWith('DEMO-')))throw new ServiceUnavailableException('Non-synthetic jurisdiction');
   const members=await tx.institutionJurisdictionMembership.findMany({where:{authorityScheme:'DEMO',jurisdictionId:{in:[...cur]},OR:[{validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},{validFrom:{lt:period.endsAt},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]}]},take:20001});
   if(members.length>20000)throw new ServiceUnavailableException('Membership limit');
   const cm=members.filter(x=>x.validFrom<=now&&(!x.validUntil||x.validUntil>now));
   const hm=members.filter(x=>x.validFrom<period.endsAt&&(!x.validUntil||x.validUntil>period.startsAt));
   if(cm.length!==hm.length||hm.some(x=>x.validFrom>period.startsAt||(x.validUntil&&x.validUntil<period.endsAt)||!cm.some(y=>y.id===x.id)))throw new ServiceUnavailableException('Changing school membership; historical policy required');
   const ids=[...new Set(cm.map(x=>x.institutionId))];
   if(ids.length!==cm.length||ids.length>5000)throw new ServiceUnavailableException('Ambiguous or excessive institutional scope');
   const schools=await tx.institution.findMany({where:{id:{in:ids}},select:{id:true,code:true,name:true},orderBy:[{name:'asc'},{id:'asc'}]});
   if(schools.length!==ids.length||schools.some(s=>!s.code.startsWith('DEMO-')))throw new ServiceUnavailableException('Non-synthetic institutional scope');
   const entries=await tx.publicationEntry.findMany({where:{publicationId:publication.id,fact:{institutionId:{in:ids},periodId:period.id,domain:q.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:q.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:q.purpose},domains:{has:q.domain}}}}}},include:{fact:{include:factInclude}},take:10001});
   if(entries.length>10000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')))throw new ServiceUnavailableException('Fact limit or source eligibility');
   // Draft eligibility: where a grade/level is explicitly selected, restrict the denominator
   // to institutions with stable offered level for the reporting period.
   const gradeCode=filters.gradeCode??filters.originGradeCode;
   const grade=gradeCode?await tx.gradeReference.findUnique({where:{curriculumId_code:{curriculumId:period.curriculumId,code:gradeCode}}}):null;
   if(gradeCode&&!grade)throw new BadRequestException('Unknown curriculum grade');
   if(filters.level&&(!['PRE_PRIMARY','PRIMARY','JUNIOR','SENIOR','SNE'].includes(filters.level)||(grade&&grade.level!==filters.level)))throw new BadRequestException('Incompatible grade and level');
   const level=(grade?.level??filters.level) as import('@prisma/client').Level|undefined;
   let eligibleIds=ids;
   if(level){
    const offered=await tx.institutionLevel.findMany({where:{institutionId:{in:ids},level,validFrom:{lt:period.endsAt},OR:[{validUntil:null},{validUntil:{gt:period.startsAt}}]}});
    if(offered.some(x=>x.validFrom>period.startsAt||(x.validUntil&&x.validUntil<period.endsAt)))throw new ServiceUnavailableException('Changing level eligibility');
    eligibleIds=[...new Set(offered.map(x=>x.institutionId))];
   }
   const eligible=new Set(eligibleIds);
   const basis=level?'STABLE_OFFERED_LEVEL_NOT_METRIC_CELL_COMPLETENESS':'REGISTERED_INSTITUTIONS_NOT_METRIC_CELL_COMPLETENESS';
   const facts=entries.filter(e=>eligible.has(e.fact.institutionId)).map(e=>toFact(e.fact));
   const bySchool=new Map<string,typeof facts>();
   for(const f of facts){const list=bySchool.get(f.institutionId)??[];list.push(f);bySchool.set(f.institutionId,list);}
   const groups=q.groupBy==='INSTITUTION'?schools:registry.filter(j=>j.tier===q.groupBy);
   const partitions=q.groupBy==='INSTITUTION'?null:partition(root.id,groups.map(g=>g.id),stable,cm);
   const geometries=q.groupBy==='INSTITUTION'||q.geometryMode==='NONE'?[]:await tx.jurisdictionGeometryVersion.findMany({where:{jurisdictionId:{in:groups.map(g=>g.id)},validFrom:{lte:period.startsAt},OR:[{validUntil:null},{validUntil:{gte:period.endsAt}}],status:{not:'REJECTED'}},orderBy:{version:'desc'},take:5001});
   if(geometries.length>5000)throw new ServiceUnavailableException('Geometry limit');
   const features:unknown[]=[],items=[];
   for(const g of groups){
    const schoolIds=(partitions?partitions.groups.get(g.id)??[]:[g.id]).filter(id=>eligible.has(id));
    const stats=summarize(m,schoolIds.flatMap(id=>bySchool.get(id)??[]),schoolIds,filters,basis);
    const candidates=geometries.filter(x=>x.jurisdictionId===g.id);
    const boundary=candidates.length===1?candidates[0]:null;
    const geom=boundary?polygonGeometry(boundary.geojson):null;
    const geometryStatus=q.groupBy==='INSTITUTION'?'NOT_APPLICABLE':q.geometryMode==='NONE'?'NOT_REQUESTED':candidates.length>1?'AMBIGUOUS':!boundary?'MISSING':!geom?'INVALID':boundary.proxy?'PROXY':boundary.status==='VERIFIED'?'VERIFIED':'PROVISIONAL';
    const item={id:g.id,code:g.code,name:g.name,tier:q.groupBy,statistics:stats,geometryStatus,geometryVersion:boundary?.version??null,sourceRef:boundary?.sourceRef??null,proxy:boundary?.proxy??null,drillable:q.groupBy!=='INSTITUTION'};
    items.push(item);
    if(geom)features.push({type:'Feature',id:g.id,geometry:geom,properties:{id:g.id,code:g.code,name:g.name,geometryStatus,geometryVersion:boundary!.version,proxy:boundary!.proxy,value:stats.value,status:stats.status,coveragePercent:stats.coveragePercent}});
   }
   // Root outline only for the already-authorised root; never include parent or sibling polygons.
   const rootCandidates=q.geometryMode==='NONE'?[]:await tx.jurisdictionGeometryVersion.findMany({where:{jurisdictionId:root.id,validFrom:{lte:period.startsAt},OR:[{validUntil:null},{validUntil:{gte:period.endsAt}}],status:{not:'REJECTED'}},take:2});
   const rb=rootCandidates.length===1?rootCandidates[0]:null;
   const rg=rb?polygonGeometry(rb.geojson):null;
   const rootGeometry=rg&&rb?{type:'Feature' as const,id:root.id,geometry:rg,properties:{id:root.id,code:root.code,name:root.name,geometryStatus:rb.proxy?'PROXY':rb.status==='VERIFIED'?'VERIFIED':'PROVISIONAL',proxy:rb.proxy,geometryVersion:rb.version}}:null;
   const total=summarize(m,facts,eligibleIds,filters,basis);
   await tx.auditEvent.create({data:{actor,action:'indicator.geographic.read',target:root.id,detail:{metric:m.code,domain:q.domain,purpose:q.purpose,publicationVersion:q.publicationVersion,groupBy:q.groupBy}}});
   return {root:{id:root.id,code:root.code,name:root.name,tier:root.tier},rootGeometry,geometryMode:q.geometryMode??'FULL',groupBy:q.groupBy,periodId:period.id,publicationVersion:publication.version,metric:m.code,metricVersion:m.version,dimensions:filters,synthetic:true,definitionStatus:'DRAFT_SYNTHETIC',authorityScheme:'DEMO',eligibility:{basis:level?'STABLE_OFFERED_LEVEL':'REGISTERED_INSTITUTIONS',level:level??null,registeredInstitutionCount:ids.length,eligibleInstitutionCount:eligibleIds.length},total,items,legend:mapLegend(items,total.unit),unmappedInstitutionCount:partitions?.unmapped.length??0,geometry:{type:'FeatureCollection',features},geometryCoverage:{expected:q.groupBy==='INSTITUTION'?0:groups.length,available:features.length,missingOrInvalid:q.groupBy==='INSTITUTION'||q.geometryMode==='NONE'?0:groups.length-features.length},disclaimer:'Draft register or offered-level denominator; approved metric eligibility, disclosure and historical approval pending. Geometry never confers authority.'};
  };
  return existingTx?work(existingTx):this.db.$transaction(work,{isolationLevel:'RepeatableRead',timeout:30000});
 }
}
@ApiTags('geographic-intelligence') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller()
export class GeographicIntelligenceController{
 constructor(private service:GeographicIntelligenceService){}
 @Get('geography/choropleth') map(@Req() r:ActorRequest,@Query() q:GeographicQuery){return this.service.evaluate(r.actor,q);}
 @Get('dashboards/geographic') dashboard(@Req() r:ActorRequest,@Query() q:GeographicQuery){return this.service.evaluate(r.actor,q);}
}
