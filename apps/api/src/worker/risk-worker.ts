import {PrismaClient,Prisma,OutboxEvent,RiskRuleVersion,RiskRule} from '@prisma/client';
import {NotFoundException} from '@nestjs/common';
import {RiskService} from '../risk';
import {PrismaService} from '../prisma.service';
import {OutboxWorker,assertWorkerEnabled} from './outbox';
import {metric,calculate,validateFilters,Filters} from '../domain/analytics';
import {canonical} from '../domain/import-validation';
import {factInclude,toFact} from '../intelligence';
export const RISK_EVENT='risk.snapshots.ready',RISK_HANDLER='keic.risk.evaluate.v1';
async function ensureLatest(tx:Prisma.TransactionClient,pubId:string,r:RiskRuleVersion&{rule:RiskRule},now:Date){
 const institutionId=r.rule.scopeKey.slice('INSTITUTION:'.length),scopeKey=r.rule.scopeKey,purpose=r.rule.purpose;
 const def=await tx.indicatorDefinition.findUnique({where:{id:r.definitionId}}),m=def&&metric(def.code);
 if(!def||!m||m.domain!==r.rule.domain||def.version!==m.version||def.state!=='DRAFT'||canonical(def.formula)!==canonical(m)||m.code==='reported_enrolment')throw Error('DEFINITION_CONFLICT');
 const filters=JSON.parse(r.dimensionKey) as Filters;validateFilters(m,filters);
 // Latest period actually represented in the manifest for the rule domain; no fabricated missing reporting period.
 const candidates=await tx.factRevision.findMany({where:{institutionId,domain:r.rule.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{synthetic:true,state:'PUBLISHED',purpose}},publicationEntries:{some:{publicationId:pubId}},period:{startsAt:{lte:now}}},select:{periodId:true,period:{select:{startsAt:true,code:true}}},distinct:['periodId'],orderBy:[{period:{startsAt:'desc'}},{periodId:'asc'}],take:2});
 if(!candidates.length)return null;
 if(candidates.length>1&&+candidates[0].period.startsAt===+candidates[1].period.startsAt)throw Error('AMBIGUOUS_PERIOD');
 const p=await tx.academicPeriod.findUniqueOrThrow({where:{id:candidates[0].periodId}});
 if(!p.code.startsWith('DEMO-'))throw Error('NON_SYNTHETIC_PERIOD');
 const key={definitionId:r.definitionId,publicationId:pubId,scopeKey,periodId:p.id,dimensionKey:r.dimensionKey,purpose};
 const existing=await tx.analyticalSnapshot.findUnique({where:{definitionId_publicationId_scopeKey_periodId_dimensionKey_purpose:key}});
 if(existing)return existing.id;
 const memberships=await tx.institutionJurisdictionMembership.findMany({where:{institutionId,authorityScheme:'DEMO',validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:p.startsAt}}]}});
 if(memberships.length!==1||memberships[0].validFrom>p.startsAt||memberships[0].validUntil&&(memberships[0].validUntil<=now||memberships[0].validUntil<p.endsAt))throw Error('HISTORICAL_SCOPE');
 const entries=await tx.publicationEntry.findMany({where:{publicationId:pubId,fact:{institutionId,periodId:p.id,domain:r.rule.domain,state:'PUBLISHED',snapshot:{state:'PUBLISHED',batch:{state:'PUBLISHED',synthetic:true,purpose,source:{enabled:true,sensitivity:'INTERNAL',allowedPurposes:{has:purpose},domains:{has:r.rule.domain}}}}}},include:{fact:{include:factInclude}},take:10001});
 if(entries.length>10000||entries.some(e=>!e.fact.snapshot.batch.source.code.startsWith('DEMO-')))throw Error('SOURCE_OR_FACT_LIMIT');
 const result=calculate(m,entries.map(e=>toFact(e.fact)),[institutionId],filters,{minimumCoverage:0,minimumCohort:null});
 const {factIds,...metadata}=result;
 const snap=await tx.analyticalSnapshot.create({data:{...key,institutionId,jurisdictionId:memberships[0].jurisdictionId,numerator:result.numerator,denominator:result.denominator,value:result.value,reportingCount:result.reportingInstitutions,expectedCount:result.expectedInstitutions,suppressed:result.status==='SUPPRESSED',unavailableReason:result.reason,resultMetadata:JSON.parse(canonical(metadata)),lineage:{create:factIds.map(factId=>({factId,transformVersion:'E08-materialise-v1'}))}}});
 return snap.id;
}
export function riskWorker(db:PrismaClient,actor:string){
 assertWorkerEnabled();
 if(process.env.KEIC_SYNTHETIC_RISK!=='true'||!actor||!process.env.KEIC_RISK_WORKER_PRINCIPAL_ID||actor!==process.env.KEIC_RISK_WORKER_PRINCIPAL_ID)throw Error('Explicit synthetic evaluator principal required');
 const risk=new RiskService(db as PrismaService);
 const handle=async(tx:Prisma.TransactionClient,event:OutboxEvent)=>{
  const payload=event.payload as {publicationId?:unknown;publicationVersion?:unknown;synthetic?:unknown};
  if(event.eventType!==RISK_EVENT||event.schemaVersion!==1||payload?.synthetic!==true||typeof payload.publicationId!=='string'||!['DataPublication','RiskRuleVersion'].includes(event.aggregateType))throw Error('EVENT_CONTRACT');
  const principal=await tx.principal.findUnique({where:{id:actor},select:{id:true,active:true}});
  if(!principal?.active)throw Error('EVALUATOR_INACTIVE');
  await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;
  const pub=await tx.dataPublication.findUnique({where:{id:payload.publicationId}});
  if(!pub?.synthetic||(event.aggregateType==='DataPublication'?(event.aggregateId!==pub.id||event.aggregateVersion!==pub.version):payload.publicationVersion!==pub.version))throw Error('INVALID_PUBLICATION');
  const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
  if(latest?.id!==pub.id){
   await tx.auditEvent.createMany({data:{actor,action:'risk.worker.superseded',target:pub.id,detail:{eventId:event.id}}});return;
  }
  const now=new Date();
  const rules=await tx.riskRuleVersion.findMany({where:{...(event.aggregateType==='RiskRuleVersion'?{id:event.aggregateId,version:event.aggregateVersion}:{}),state:'APPROVED',effectiveFrom:{lte:now},OR:[{effectiveUntil:null},{effectiveUntil:{gt:now}}],rule:{scopeKey:{startsWith:'INSTITUTION:'},code:{startsWith:'DEMO-RISK-'}}},include:{rule:true},take:501});
  if(rules.length>500)throw Error('RULE_LIMIT');
  let evaluated=0,denied=0,noPeriod=0;
  for(const r of rules){
   const q={institutionId:r.rule.scopeKey.slice('INSTITUTION:'.length),domain:r.rule.domain,purpose:r.rule.purpose};
   try{await risk.authorise(tx,actor,q,'risk:evaluate');if(!r.approvedBy)throw Error('APPROVER_MISSING');await risk.authorise(tx,r.approvedBy,q,'risk:rule:approve');}
   catch(e){if(e instanceof NotFoundException){denied++;continue;}throw e;}
   const indicatorId=await ensureLatest(tx,pub.id,r,now);
   if(!indicatorId){noPeriod++;continue;}
   await risk.evaluate(actor,r.id,{...q,indicatorId},tx);evaluated++;
  }
  await tx.auditEvent.createMany({data:{actor,action:'risk.worker.completed',target:pub.id,detail:{eventId:event.id,evaluated,denied,noPeriod}}});
 };
 return new OutboxWorker(db,handle,RISK_EVENT,RISK_HANDLER,'Serializable');
}
