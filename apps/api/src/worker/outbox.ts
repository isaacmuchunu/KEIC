import {randomUUID} from 'node:crypto';
import {Prisma,PrismaClient,OutboxEvent} from '@prisma/client';
import {retryDelayMs} from '../domain/materialisation';
export const HANDLER='keic.indicator.materialise.v1';
const EVENT='snapshot.published';
const MAX_ATTEMPTS=5;
export function assertWorkerEnabled(){
 if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true'||process.env.KEIC_SYNTHETIC_PUBLICATION!=='true'||process.env.KEIC_SYNTHETIC_WORKER!=='true')throw Error('Worker restricted to disposable synthetic database');
}
type Handler=(tx:Prisma.TransactionClient,event:OutboxEvent)=>Promise<void>;
export class OutboxWorker{
 constructor(private db:PrismaClient,private handler:Handler,private eventType=EVENT,private handlerName=HANDLER,private isolation:Prisma.TransactionIsolationLevel='ReadCommitted'){}
 async claim(){
  assertWorkerEnabled();
  // Exhausted crashed leases cannot remain PROCESSING forever.
  await this.db.$executeRaw`UPDATE "OutboxEvent" SET state='DEAD_LETTER', "leaseToken"=NULL, "leaseUntil"=NULL,"lastErrorCode"='ATTEMPTS_EXHAUSTED' WHERE "eventType"=${this.eventType} AND attempts>=${MAX_ATTEMPTS} AND ((state='PROCESSING' AND "leaseUntil"<=CURRENT_TIMESTAMP) OR state IN ('PENDING','FAILED'))`;
  const token=randomUUID();
  const rows=await this.db.$queryRaw<OutboxEvent[]>`
   WITH candidate AS (
    SELECT id FROM "OutboxEvent" WHERE "eventType"=${this.eventType} AND attempts<${MAX_ATTEMPTS}
    AND ((state IN ('PENDING','FAILED') AND "availableAt"<=CURRENT_TIMESTAMP) OR (state='PROCESSING' AND "leaseUntil"<=CURRENT_TIMESTAMP))
    ORDER BY "availableAt", "createdAt", id FOR UPDATE SKIP LOCKED LIMIT 1
   )
   UPDATE "OutboxEvent" o SET state='PROCESSING', attempts=o.attempts+1, "leaseToken"=${token},"leaseUntil"=CURRENT_TIMESTAMP+INTERVAL '120 seconds'
   FROM candidate WHERE o.id=candidate.id RETURNING o.*
  `;
  return rows[0]??null;
 }
 async process(event:OutboxEvent){
  assertWorkerEnabled();
  if(!event.leaseToken)return 'LOST_LEASE';
  try{
   return await this.db.$transaction(async tx=>{
    // Lock the event until effects and receipt commit; reclaimers skip it.
    const rows=await tx.$queryRaw<OutboxEvent[]>`SELECT * FROM "OutboxEvent" WHERE id=${event.id} AND state='PROCESSING' AND "leaseToken"=${event.leaseToken} AND "leaseUntil">CURRENT_TIMESTAMP FOR UPDATE`;
    const current=rows[0];if(!current)return 'LOST_LEASE';
    const key={eventId:current.id,handler:this.handlerName};
    const receipt=await tx.eventReceipt.findUnique({where:{eventId_handler:key}});
    if(!receipt){await this.handler(tx,current);await tx.eventReceipt.create({data:key});}
    await tx.outboxEvent.update({where:{id:current.id},data:{state:'DELIVERED',deliveredAt:new Date(),leaseUntil:null,leaseToken:null,lastErrorCode:null}});
    return 'DELIVERED';
   },{isolationLevel:this.isolation,timeout:90000,maxWait:5000});
  }catch{
   // Never expose exception payload or credentials. Token fences stale workers.
   const terminal=event.attempts>=MAX_ATTEMPTS;
   const changed=await this.db.outboxEvent.updateMany({where:{id:event.id,state:'PROCESSING',leaseToken:event.leaseToken},data:{state:terminal?'DEAD_LETTER':'FAILED',lastErrorCode:'HANDLER_FAILED',leaseUntil:null,leaseToken:null,availableAt:new Date(Date.now()+retryDelayMs(event.attempts))}});
   return changed.count===1?(terminal?'DEAD_LETTER':'RETRY_SCHEDULED'):'LOST_LEASE';
  }
 }
 async once(){const event=await this.claim();return event?this.process(event):'IDLE';}
}
