const {test}=require('node:test'),assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client');
const {signCommand,challenge,executeSigned,runPooledCommand}=require('../dist/domain/pooled-command');
const fixture=require('../lib/synthetic/pool-fixture.cjs');
const db=new PrismaClient();let pool;
const denied=e=>e.code==='P2010'&&e.meta?.code==='42501';
test('one pooled login: authenticated transaction envelope, no base privileges, actor isolation, rollback and replay denial',async()=>{
 try{
  assert.equal(process.env.KEIC_DISPOSABLE_DB_NAME,'keic_ci');
  const u=new URL(process.env.DATABASE_URL);u.username='keic_pool_gateway';u.password=process.env.KEIC_POOL_DB_PASSWORD;u.searchParams.set('connection_limit','1');
  const key=Buffer.from(process.env.KEIC_POOL_SIGNING_KEY,'hex');pool=new PrismaClient({datasourceUrl:u.href});
  const f=await fixture(db);
  const run=(actor,op,args={})=>runPooledCommand(pool,key,actor,op,args);
  const grants=await pool.$queryRaw`SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','keic_private') AND c.relkind IN ('r','p','v','m') AND (has_table_privilege(c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES') OR has_any_column_privilege(c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))`;
  assert.deepEqual(grants,[]);
  for(const q of ['SELECT * FROM public."Principal"','SELECT * FROM public."FactRevision"','SELECT * FROM keic_private.pool_signing_key','SET ROLE keic_pool_executor','SELECT keic_reporting.resource_for_actor(NULL,NULL,NULL,NULL,1,NULL,NULL,NULL,1,NULL)'])await assert.rejects(()=>pool.$executeRawUnsafe(q),denied);
  const args={assignmentId:f.assignment.id,schoolId:f.school.id,periodId:f.snapshot.periodId,publicationVersion:f.snapshot.publication.version,domain:'WORKFORCE',purpose:'DEMO',metric:'teacher_coverage',definitionVersion:f.snapshot.definition.version,dimensions:f.snapshot.dimensionKey};
  const read=await run(f.author.id,'resource.read',args);assert.equal(read.institutionId,f.school.id);
  await assert.rejects(()=>run(f.reviewer.id,'resource.read',args),denied);
  await assert.rejects(()=>run(f.author.id,'resource.read',{...args,schoolId:f.other.id}),denied);
  const a=await run(f.author.id,'notifications.list'),b=await run(f.reviewer.id,'notifications.list');
  assert.ok(a.some(n=>n.id===f.ownNote.id));assert.ok(!a.some(n=>n.id===f.otherNote.id));assert.ok(b.some(n=>n.id===f.otherNote.id));assert.ok(!b.some(n=>n.id===f.ownNote.id));
  await assert.rejects(()=>run(f.author.id,'notifications.ack',{id:f.otherNote.id}),denied);
  assert.equal((await run(f.author.id,'intake.own_status',{id:f.batch.id})).id,f.batch.id);
  await assert.rejects(()=>run(f.reviewer.id,'intake.own_status',{id:f.batch.id}),denied);
  let replay,pid;
  await pool.$transaction(async tx=>{const c=await challenge(tx);pid=c.pid;replay=signCommand(key,c,f.author.id,'notifications.list',{});await executeSigned(tx,replay)});
  await assert.rejects(()=>pool.$transaction(async tx=>{assert.equal((await challenge(tx)).pid,pid);await executeSigned(tx,replay)}),denied);
  await assert.rejects(()=>pool.$transaction(async tx=>{const c=await challenge(tx),signed=signCommand(key,c,f.author.id,'notifications.list',{});await executeSigned(tx,{...signed,envelope:signed.envelope.replace(f.author.id,f.reviewer.id)})}),denied);
  await assert.rejects(()=>pool.$transaction(async tx=>{const c=await challenge(tx);await tx.$queryRaw`SELECT set_config('keic.actor_id',${f.reviewer.id},true)`;await executeSigned(tx,signCommand(key,c,f.author.id,'notifications.ack',{id:f.otherNote.id}))}),denied);
  await assert.rejects(()=>pool.$transaction(async tx=>executeSigned(tx,signCommand(key,await challenge(tx),f.author.id,'notifications.list',{},Math.floor(Date.now()/1000)-60))),denied);
  await assert.rejects(()=>pool.$transaction(async tx=>{const result=await executeSigned(tx,signCommand(key,await challenge(tx),f.author.id,'notifications.ack',{id:f.ownNote.id}));assert.equal(result.changed,true);throw Error('rollback rehearsal')}),/rollback rehearsal/);
  assert.equal((await db.notificationRecord.findUniqueOrThrow({where:{id:f.ownNote.id}})).readAt,null);
  assert.equal((await run(f.author.id,'notifications.ack',{id:f.ownNote.id})).changed,true);
  assert.equal((await run(f.author.id,'notifications.ack',{id:f.ownNote.id})).changed,false);
  assert.equal((await db.notificationRecord.findUniqueOrThrow({where:{id:f.otherNote.id}})).readAt,null);
  await assert.rejects(()=>run(f.author.id,'admin.assign',{}),denied);
  const concurrent=await Promise.all(Array.from({length:8},(_,i)=>run(i%2?f.reviewer.id:f.author.id,'notifications.list')));
  concurrent.forEach((rows,i)=>assert.ok(rows.some(n=>n.id===(i%2?f.otherNote.id:f.ownNote.id))&&!rows.some(n=>n.id===(i%2?f.ownNote.id:f.otherNote.id))));
  // Disable signing key; a valid previously issued credential cannot bypass revocation.
  await db.$executeRaw`UPDATE keic_private.pool_signing_key SET enabled=false`;
  await assert.rejects(()=>run(f.author.id,'notifications.list'),denied);
  console.log(JSON.stringify({poolIsolation:true,baseRelationsGranted:grants.length,concurrentAlternatingUsers:8,productionEnabled:false}));
 }finally{await pool?.$disconnect();await db.$executeRaw`DELETE FROM keic_private.pool_signing_key`.catch(()=>{});await db.$disconnect();}
});
