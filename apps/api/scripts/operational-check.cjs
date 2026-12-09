// Read-only operator CLI. No HTTP exposure, credentials, row payloads, IDs or automatic queue replay.
require('dotenv').config();
const {PrismaClient}=require('@prisma/client');
const {assertSyntheticRuntime,assertDatabaseIdentity}=require('../dist/domain/runtime-boundary');
const {performance}=require('node:perf_hooks');
async function check(){
 const runtime=assertSyntheticRuntime(process.env),db=new PrismaClient(),start=performance.now();
 try{
  await db.$connect();
  const result=await db.$transaction(async tx=>{
   await tx.$executeRaw`SET TRANSACTION READ ONLY`;
   await tx.$executeRaw`SET LOCAL statement_timeout='5s'`;
   const [identity]=await tx.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;
   assertDatabaseIdentity(runtime.databaseName,identity);
   const queue=await tx.$queryRaw`SELECT "eventType" AS type,state::text AS state,count(*)::int AS count FROM "OutboxEvent" GROUP BY "eventType",state ORDER BY 1,2`;
   const [lag]=await tx.$queryRaw`SELECT COALESCE(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP-MIN("availableAt"))),0)::float8 AS "oldestReadySeconds" FROM "OutboxEvent" WHERE state IN ('PENDING','FAILED') AND "availableAt"<=CURRENT_TIMESTAMP`;
   const [leases]=await tx.$queryRaw`SELECT count(*)::int AS count FROM "OutboxEvent" WHERE state='PROCESSING' AND "leaseUntil"<=CURRENT_TIMESTAMP`;
   const latest=await tx.dataPublication.findFirst({where:{synthetic:true},orderBy:{version:'desc'},select:{version:true,createdAt:true}});
   const [visibility]=await tx.$queryRaw`SELECT current_user::text AS role,rolsuper OR rolbypassrls AS unrestricted FROM pg_roles WHERE rolname=current_user`;
   const [nonSynthetic]=await tx.$queryRaw`SELECT EXISTS(SELECT 1 FROM "ImportBatch" WHERE NOT synthetic) OR EXISTS(SELECT 1 FROM "DataPublication" WHERE NOT synthetic) AS found`;
   if(nonSynthetic.found)throw Error('Non-synthetic records present');
   return {queue:queue.map(q=>({type:['snapshot.published','risk.snapshots.ready'].includes(q.type)?q.type:'OTHER',state:q.state,count:q.count})),oldestReadySeconds:Math.max(0,Math.round(lag.oldestReadySeconds)),expiredLeases:leases.count,latestPublication:latest,inventoryVisibility:visibility.unrestricted?'OWNER_OR_BYPASS':'ROLE_FILTERED'};
  },{timeout:10000});
  const deadLetters=result.queue.filter(x=>x.state==='DEAD_LETTER').reduce((n,x)=>n+x.count,0);
  const alerts=[...(deadLetters?['DEAD_LETTER_PRESENT']:[]),...(result.expiredLeases?['EXPIRED_LEASES']:[]),...(result.oldestReadySeconds>300?['READY_QUEUE_AGE']:[]),...(result.inventoryVisibility==='ROLE_FILTERED'?['INDEPENDENT_DATA_INVENTORY_REQUIRED']:[]),...(!runtime.identityConfigured?['IDENTITY_NOT_CONFIGURED']:[]),...(!runtime.parserConfigured?['PARSER_NOT_CONFIGURED']:[]),...(!result.latestPublication?['NO_PUBLISHED_DATA']:[])];
  return {mode:runtime.mode,productionEnabled:false,identityConfigured:runtime.identityConfigured,parserConfigured:runtime.parserConfigured,elapsedMs:Math.round(performance.now()-start),...result,deadLetters,alerts,thresholds:{readyQueueSeconds:300},status:alerts.length?'REVIEW_REQUIRED':'SYNTHETIC_CHECK_PASSED'};
 }finally{await db.$disconnect();}
}
check().then(r=>{console.log(JSON.stringify(r));if(process.argv.includes('--strict')&&r.alerts.length)process.exitCode=2;}).catch(()=>{console.error(JSON.stringify({status:'CHECK_FAILED',productionEnabled:false}));process.exitCode=1;});
