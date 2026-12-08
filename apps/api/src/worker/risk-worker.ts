import {PrismaClient,Prisma,OutboxEvent} from '@prisma/client';
import {NotFoundException} from '@nestjs/common';
import {RiskService} from '../risk';
import {PrismaService} from '../prisma.service';
import {OutboxWorker,assertWorkerEnabled} from './outbox';
export const RISK_EVENT='risk.snapshots.ready',RISK_HANDLER='keic.risk.evaluate.v1';
export function riskWorker(db:PrismaClient,actor:string){
 assertWorkerEnabled();
 if(process.env.KEIC_SYNTHETIC_RISK!=='true'||!actor||!process.env.KEIC_RISK_WORKER_PRINCIPAL_ID||actor!==process.env.KEIC_RISK_WORKER_PRINCIPAL_ID)throw Error('Explicit synthetic evaluator principal required');
 const risk=new RiskService(db as PrismaService);
 const handle=async(tx:Prisma.TransactionClient,event:OutboxEvent)=>{
  const payload=event.payload as {publicationId?:unknown;synthetic?:unknown};
  if(event.eventType!==RISK_EVENT||event.schemaVersion!==1||event.aggregateType!=='DataPublication'||payload?.synthetic!==true||payload.publicationId!==event.aggregateId)throw Error('EVENT_CONTRACT');
  const principal=await tx.principal.findUnique({where:{id:actor}});
  if(!principal?.active)throw Error('EVALUATOR_INACTIVE');
  await tx.$queryRaw`SELECT set_config('keic.actor_id',${actor},true)`;
  const pub=await tx.dataPublication.findUnique({where:{id:event.aggregateId}});
  if(!pub?.synthetic||pub.version!==event.aggregateVersion)throw Error('INVALID_PUBLICATION');
  const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'}});
  if(latest?.id!==pub.id){
   await tx.auditEvent.create({data:{actor,action:'risk.worker.superseded',target:pub.id,detail:{eventId:event.id}}});return;
  }
  const now=new Date();
  const snapshots=await tx.analyticalSnapshot.findMany({where:{publicationId:pub.id,institutionId:{not:null},definition:{rules:{some:{state:'APPROVED'}}}},take:5001});
  if(snapshots.length>5000)throw Error('SNAPSHOT_LIMIT');
  let evaluated=0,denied=0;
  for(const s of snapshots){
   const rules=await tx.riskRuleVersion.findMany({where:{definitionId:s.definitionId,dimensionKey:s.dimensionKey,state:'APPROVED',effectiveFrom:{lte:now},OR:[{effectiveUntil:null},{effectiveUntil:{gt:now}}],rule:{scopeKey:s.scopeKey,purpose:s.purpose,code:{startsWith:'DEMO-RISK-'}}},include:{rule:true},take:101});
   if(rules.length>100)throw Error('RULE_LIMIT');
   for(const r of rules){
    if(evaluated+denied>=500)throw Error('EVALUATION_LIMIT');
    const q={institutionId:s.institutionId!,domain:r.rule.domain,purpose:s.purpose,indicatorId:s.id};
    try{await risk.authorise(tx,actor,q,'risk:evaluate');if(!r.approvedBy)throw Error('APPROVER_MISSING');await risk.authorise(tx,r.approvedBy,q,'risk:rule:approve');}
    catch(e){if(e instanceof NotFoundException){denied++;continue;}throw e;}
    await risk.evaluate(actor,r.id,q,tx);evaluated++;
   }
  }
  await tx.auditEvent.create({data:{actor,action:'risk.worker.completed',target:pub.id,detail:{eventId:event.id,evaluated,denied,snapshots:snapshots.length}}});
 };
 return new OutboxWorker(db,handle,RISK_EVENT,RISK_HANDLER,'Serializable');
}
