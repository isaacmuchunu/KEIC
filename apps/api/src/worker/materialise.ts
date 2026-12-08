import {OutboxEvent,Prisma,CalculationType,Domain} from '@prisma/client';
import {calculate,MetricSpec} from '../domain/analytics';
import {canonical} from '../domain/import-validation';
import {plansFor} from '../domain/materialisation';
import {factInclude,toFact} from '../intelligence';
const transform='E08-materialise-v1';
function formula(m:MetricSpec):Prisma.InputJsonValue{return JSON.parse(canonical(m)) as Prisma.InputJsonValue;}
async function definition(tx:Prisma.TransactionClient,m:MetricSpec){
 const calculation:CalculationType=m.operation==='GAP'?'POSITIVE_GAP':m.operation==='SUM'?'SUM':'RATIO';
 const data={code:m.code,version:m.version,domain:m.domain,calculation,unit:m.unit,grain:m.kind,allowedDimensions:[...m.dimensions],formula:formula(m),state:'DRAFT' as const,effectiveFrom:new Date('2026-01-01T00:00:00Z')};
 const d=await tx.indicatorDefinition.upsert({where:{code_version:{code:m.code,version:m.version}},create:data,update:{}});
 if(d.state!=='DRAFT'||d.domain!==m.domain||d.calculation!==calculation||canonical(d.formula)!==canonical(data.formula))throw Error('DEFINITION_VERSION_CONFLICT');
 return d;
}
export async function materialise(tx:Prisma.TransactionClient,event:OutboxEvent){
 const payload=event.payload as {publicationId?:unknown;batchId?:unknown;domain?:unknown;synthetic?:unknown};
 if(!payload||event.schemaVersion!==1||event.eventType!=='snapshot.published'||event.aggregateType!=='DataPublication'||payload.synthetic!==true||payload.publicationId!==event.aggregateId||typeof payload.batchId!=='string')throw Error('EVENT_CONTRACT');
 const pub=await tx.dataPublication.findUnique({where:{id:event.aggregateId}});
 const batch=await tx.importBatch.findUnique({where:{id:payload.batchId},include:{source:true}});
 if(!pub?.synthetic||pub.version!==event.aggregateVersion||!batch?.synthetic||batch.state!=='PUBLISHED'||batch.domain!==payload.domain||!batch.source.code.startsWith('DEMO-')||!batch.source.enabled||batch.source.sensitivity!=='INTERNAL'||!batch.source.allowedPurposes.includes(batch.purpose)||!batch.source.domains.includes(batch.domain))throw Error('INELIGIBLE_EVENT');
 const changed=await tx.publicationEntry.findMany({where:{publicationId:pub.id,fact:{batchId:batch.id,state:'PUBLISHED'}},select:{fact:{select:{institutionId:true,periodId:true,domain:true}}},take:501});
 if(!changed.length||changed.length>500||changed.some(e=>e.fact.domain!==batch.domain))throw Error('INVALID_CHANGED_FACTS');
 const groups=new Map<string,{institutionId:string;periodId:string;domain:Domain}>();
 for(const {fact} of changed)groups.set(canonical(fact),fact);
 let snapshots=0;
 for(const group of groups.values()){
  const school=await tx.institution.findUnique({where:{id:group.institutionId}});
  const period=await tx.academicPeriod.findUnique({where:{id:group.periodId}});
  if(!school?.code.startsWith('DEMO-')||!period?.code.startsWith('DEMO-'))throw Error('NON_SYNTHETIC_SCOPE');
  const entries=await tx.publicationEntry.findMany({where:{publicationId:pub.id,fact:{...group,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose:batch.purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:batch.purpose},domains:{has:group.domain}}}}}},include:{fact:{include:factInclude}},take:10001});
  if(!entries.length||entries.length>10000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')))throw Error('FACT_LIMIT_OR_SOURCE');
  const facts=entries.map(e=>toFact(e.fact));
  // Resolve historical membership at every observation; never fall back to current legacy parent.
  const memberships=await tx.institutionJurisdictionMembership.findMany({where:{institutionId:school.id,authorityScheme:'DEMO'}});
  const jurisdictions=new Set<string>();
  for(const f of facts){
   const active=memberships.filter(m=>m.validFrom<=f.observedAt&&(!m.validUntil||m.validUntil>f.observedAt));
   if(active.length!==1)throw Error('UNRESOLVED_HISTORICAL_MEMBERSHIP');
   jurisdictions.add(active[0].jurisdictionId);
  }
  if(jurisdictions.size!==1)throw Error('MIXED_HISTORICAL_SCOPE');
  const jurisdictionId=[...jurisdictions][0];
  const plans=plansFor(facts);
  for(const plan of plans){
   if(plan.metric.domain!==group.domain||++snapshots>5000)throw Error('SNAPSHOT_LIMIT_OR_DOMAIN');
   const result=calculate(plan.metric,facts,[school.id],plan.filters,{minimumCoverage:0,minimumCohort:null});
   const d=await definition(tx,plan.metric);
   const {factIds,...metadata}=result;
   const key={definitionId:d.id,publicationId:pub.id,scopeKey:'INSTITUTION:'+school.id,periodId:period.id,dimensionKey:plan.dimensionKey,purpose:batch.purpose};
   // Event receipt is the primary idempotency fence; existing snapshot must match exactly.
   const existing=await tx.analyticalSnapshot.findUnique({where:{definitionId_publicationId_scopeKey_periodId_dimensionKey_purpose:key},include:{lineage:true}});
   if(existing){
    if(canonical(existing.resultMetadata)!==canonical(metadata)||existing.jurisdictionId!==jurisdictionId||canonical(existing.lineage.map(l=>l.factId).sort())!==canonical(factIds))throw Error('SNAPSHOT_CONFLICT');
    continue;
   }
   await tx.analyticalSnapshot.create({data:{...key,institutionId:school.id,jurisdictionId,numerator:result.numerator,denominator:result.denominator,value:result.value,reportingCount:result.reportingInstitutions,expectedCount:result.expectedInstitutions,suppressed:result.status==='SUPPRESSED',unavailableReason:result.reason,resultMetadata:JSON.parse(canonical(metadata)),lineage:{create:factIds.map(factId=>({factId,transformVersion:transform}))}}});
  }
 }
 if(process.env.KEIC_SYNTHETIC_RISK==='true')await tx.outboxEvent.upsert({where:{aggregateType_aggregateId_aggregateVersion_eventType:{aggregateType:'DataPublication',aggregateId:pub.id,aggregateVersion:pub.version,eventType:'risk.snapshots.ready'}},create:{eventType:'risk.snapshots.ready',aggregateType:'DataPublication',aggregateId:pub.id,aggregateVersion:pub.version,payload:{publicationId:pub.id,synthetic:true}},update:{}});
 await tx.auditEvent.create({data:{actor:'SYSTEM:E08-SYNTHETIC',action:'indicator.materialised',target:pub.id,detail:{eventId:event.id,groups:groups.size,snapshots,purpose:batch.purpose}}});
}
