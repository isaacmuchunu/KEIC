import 'dotenv/config';
import {PrismaClient} from '@prisma/client';
import {setTimeout as delay} from 'node:timers/promises';
import {assertWorkerEnabled,OutboxWorker} from './outbox';
import {materialise} from './materialise';
import {riskWorker} from './risk-worker';
async function main(){
 assertWorkerEnabled();
 const db=new PrismaClient();let stop=false;
 const shutdown=()=>{stop=true;};
 process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
 try{
  await db.$connect();
  const worker=process.argv.includes('--risk')?riskWorker(db,process.env.KEIC_RISK_WORKER_PRINCIPAL_ID??''):new OutboxWorker(db,materialise);
  do{
   const result=await worker.once();
   console.log(JSON.stringify({component:'indicator-worker',result}));
   if(process.argv.includes('--once'))break;
   if(result==='IDLE'||result==='RETRY_SCHEDULED'||result==='LOST_LEASE')await delay(1000);
  }while(!stop);
 }finally{await db.$disconnect();}
}
main().catch(()=>{console.error('Worker stopped: configuration or database failure; sensitive details omitted.');process.exitCode=1;});
