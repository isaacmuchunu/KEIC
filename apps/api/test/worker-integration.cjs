const test=require('node:test');const assert=require('node:assert/strict');const {PrismaClient}=require('@prisma/client');const {OutboxWorker,HANDLER}=require('../dist/worker/outbox');const {materialise}=require('../dist/worker/materialise');
const db=new PrismaClient();
const {assertMaterialiserRole}=require('../dist/domain/service-role');
let workerDb;
test('worker leases, historical snapshots, receipts and retry fencing',async()=>{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');
 try{
  assert.ok(process.env.KEIC_WORKER_DB_PASSWORD);
  const u=new URL(process.env.DATABASE_URL);u.username='keic_materialiser';u.password=process.env.KEIC_WORKER_DB_PASSWORD;
  workerDb=new PrismaClient({datasourceUrl:u.href});await workerDb.$connect();await assertMaterialiserRole(workerDb);
  for(const q of ['SELECT count(*) FROM "Principal"','SELECT count(*) FROM "RawImportRecord"','SELECT count(*) FROM "AuditEvent"','DELETE FROM "FactRevision" WHERE false','UPDATE "DataPublication" SET synthetic=false WHERE false','UPDATE "OutboxEvent" SET payload=\'{}\'::jsonb WHERE false','CREATE TABLE public.forbidden_worker_test(id int)']){
   await assert.rejects(()=>workerDb.$executeRawUnsafe(q),e=>e.code==='P2010'&&e.meta?.code==='42501');
  }
  assert.equal(await workerDb.importBatch.count({where:{state:{not:'PUBLISHED'}}}),0);
  const w=new OutboxWorker(workerDb,materialise);
  const [a,b]=await Promise.all([w.claim(),w.claim()]);assert.ok(a&&b);assert.notEqual(a.id,b.id);
  assert.equal(await w.process(a),'DELIVERED');assert.equal(await w.process(b),'DELIVERED');
  assert.equal(await w.process(a),'LOST_LEASE');
  assert.equal(await w.once(),'DELIVERED');assert.equal(await w.once(),'IDLE');
  const snaps=await db.analyticalSnapshot.findMany({where:{dimensionKey:'{}',definition:{code:'reported_enrolment'},purpose:'DEMO'},include:{publication:true,lineage:true},orderBy:{publication:{version:'asc'}}});
  assert.deepEqual(snaps.map(s=>s.value.toString()),['40','45','65']);
  assert.equal(snaps[0].lineage.length,1);assert.equal(snaps[2].lineage.length,2);
  assert.equal(await db.eventReceipt.count({where:{handler:HANDLER}}),3);
  await assert.rejects(()=>db.analyticalSnapshot.update({where:{id:snaps[0].id},data:{value:99}}));
  const bad=await db.outboxEvent.create({data:{eventType:'snapshot.published',aggregateType:'DataPublication',aggregateId:'invalid-test',aggregateVersion:1,payload:{synthetic:true}}});
  let lease=await w.claim();assert.equal(lease.id,bad.id);assert.equal(await w.process(lease),'RETRY_SCHEDULED');
  assert.equal(await w.once(),'IDLE');
  await db.outboxEvent.update({where:{id:bad.id},data:{availableAt:new Date(0)}});
  lease=await w.claim();assert.equal(lease.attempts,2);
  await db.outboxEvent.update({where:{id:bad.id},data:{leaseUntil:new Date(0)}});
  const reclaimed=await w.claim();assert.notEqual(reclaimed.leaseToken,lease.leaseToken);assert.equal(await w.process(lease),'LOST_LEASE');
  assert.equal(await w.process(reclaimed),'RETRY_SCHEDULED');
  await db.outboxEvent.update({where:{id:bad.id},data:{availableAt:new Date(0),attempts:4}});
  assert.equal(await w.once(),'DEAD_LETTER');
  assert.equal(await db.eventReceipt.count({where:{eventId:bad.id}}),0);
 }finally{await workerDb?.$disconnect();await db.$disconnect();}
});
