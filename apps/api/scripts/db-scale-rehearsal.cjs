// Isolated temporary-table benchmark of representative query shape; no persistent or operational rows.
require('dotenv').config();
const {PrismaClient}=require('@prisma/client'),{performance}=require('node:perf_hooks'),assert=require('node:assert/strict');
const {assertSyntheticRuntime,assertDatabaseIdentity}=require('../dist/domain/runtime-boundary');
async function run(){
 const cfg=assertSyntheticRuntime(process.env);if(cfg.databaseName!=='keic_ci')throw Error('Disposable CI only');
 const db=new PrismaClient();
 try{return await db.$transaction(async tx=>{
  const [id]=await tx.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(cfg.databaseName,id);
  await tx.$executeRaw`SET LOCAL statement_timeout='20s'`;
  await tx.$executeRaw`CREATE TEMP TABLE assurance_facts (id integer PRIMARY KEY, school integer NOT NULL, period integer NOT NULL, domain integer NOT NULL, amount integer NOT NULL) ON COMMIT DROP`;
  await tx.$executeRaw`CREATE TEMP TABLE assurance_entries (publication integer NOT NULL, fact integer NOT NULL, PRIMARY KEY(publication,fact)) ON COMMIT DROP`;
  await tx.$executeRaw`INSERT INTO assurance_facts SELECT i,((i-1)%50000)+1,((i-1)/50000)+1,((i-1)%5)+1,1 FROM generate_series(1,500000) i`;
  await tx.$executeRaw`INSERT INTO assurance_entries SELECT 1,id FROM assurance_facts`;
  await tx.$executeRaw`ANALYZE assurance_facts`;await tx.$executeRaw`ANALYZE assurance_entries`;
  const query='SELECT count(*)::int AS n, sum(f.amount)::int AS total FROM assurance_facts f JOIN assurance_entries e ON e.fact=f.id WHERE e.publication=1 AND f.school BETWEEN 1 AND 100 AND f.period=10 AND f.domain=1';
  const measure=async()=>{const times=[];for(let i=0;i<8;i++){const start=performance.now();const [r]=await tx.$queryRawUnsafe(query);assert.deepEqual(r,{n:20,total:20});times.push(performance.now()-start);}times.sort((a,b)=>a-b);return {runs:8,p50Ms:Number(times[3].toFixed(2)),p95Ms:Number(times[7].toFixed(2))};};
  const before=await measure();
  await tx.$executeRaw`CREATE INDEX ON assurance_facts(school,period,domain)`;await tx.$executeRaw`CREATE INDEX ON assurance_entries(fact,publication)`;
  await tx.$executeRaw`ANALYZE assurance_facts`;await tx.$executeRaw`ANALYZE assurance_entries`;
  const after=await measure();
  return {scope:'TEMPORARY_TABLE_QUERY_SHAPE_NOT_APPLICATION_LOAD_TEST',institutions:50000,facts:500000,publicationEntries:500000,matchedRows:20,before,after,productionEnabled:false,limitations:['Single connection, warm cache, simplified integer keys and tables','No authenticated concurrency, RLS overhead, writes, network or failover','No contractual latency target or national capacity claim']};
 },{timeout:90000});}finally{await db.$disconnect();}
}
run().then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('Disposable scale rehearsal failed');process.exitCode=1});
