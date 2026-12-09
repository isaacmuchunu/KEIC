import {assertMaterialiserRole,assertRiskEvaluatorRole} from '../domain/service-role';
import 'dotenv/config';
import {assertSyntheticRuntime,assertDatabaseIdentity} from '../domain/runtime-boundary';
import {writeFile,rename,unlink} from 'node:fs/promises';
import {PrismaClient} from '@prisma/client';
import {setTimeout as delay} from 'node:timers/promises';
import {assertWorkerEnabled,OutboxWorker} from './outbox';
import {materialise} from './materialise';
import {riskWorker} from './risk-worker';
async function main(){
 const runtime=assertSyntheticRuntime(process.env);assertWorkerEnabled();
 const db=new PrismaClient();let stop=false;
 const shutdown=()=>{stop=true;};
 process.once('SIGINT',shutdown);process.once('SIGTERM',shutdown);
 try{
  await db.$connect();const [identity]=await db.$queryRaw<{name:string;schema:string}[]>`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(runtime.databaseName,identity);
  if(process.argv.includes('--risk'))await assertRiskEvaluatorRole(db);else await assertMaterialiserRole(db);
  const worker=process.argv.includes('--risk')?riskWorker(db,process.env.KEIC_RISK_WORKER_PRINCIPAL_ID??''):new OutboxWorker(db,materialise);
  do{
   const result=await worker.once();
   if(!process.argv.includes('--once')){await writeFile('/tmp/keic-worker-heartbeat.tmp',JSON.stringify({at:Date.now()}),{mode:0o600});await rename('/tmp/keic-worker-heartbeat.tmp','/tmp/keic-worker-heartbeat.json');}
   console.log(JSON.stringify({component:'indicator-worker',result}));
   if(process.argv.includes('--once'))break;
   if(result==='IDLE'||result==='RETRY_SCHEDULED'||result==='LOST_LEASE')await delay(1000);
  }while(!stop);
 }finally{if(!process.argv.includes('--once'))await unlink('/tmp/keic-worker-heartbeat.json').catch(()=>undefined);await db.$disconnect();}
}
main().catch(()=>{console.error('Worker stopped: configuration or database failure; sensitive details omitted.');process.exitCode=1;});
