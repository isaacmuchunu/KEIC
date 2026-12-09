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
  const identity=p=>({issuer:p.issuer,subject:p.subject,expiresAt:Math.floor(Date.now()/1000)+600});
  const run=(actor,op,args={})=>runPooledCommand(pool,key,identity(actor),op,args);
  const grants=await pool.$queryRaw`SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','keic_private') AND c.relkind IN ('r','p','v','m') AND (has_table_privilege(c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES') OR has_any_column_privilege(c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))`;
  assert.deepEqual(grants,[]);
  for(const q of ['SELECT * FROM public."Principal"','SELECT * FROM public."FactRevision"','SELECT * FROM keic_private.pool_signing_key','SET ROLE keic_pool_executor','SELECT keic_reporting.resource_for_actor(NULL,NULL,NULL,NULL,1,NULL,NULL,NULL,1,NULL)'])await assert.rejects(()=>pool.$executeRawUnsafe(q),denied);
  const args={assignmentId:f.assignment.id,schoolId:f.school.id,periodId:f.snapshot.periodId,publicationVersion:f.snapshot.publication.version,domain:'WORKFORCE',purpose:'DEMO',metric:'teacher_coverage',definitionVersion:f.snapshot.definition.version,dimensions:f.snapshot.dimensionKey};
  const read=await run(f.author,'resource.read',args);assert.equal(read.institutionId,f.school.id);
  await assert.rejects(()=>run(f.reviewer,'resource.read',args),denied);
  await assert.rejects(()=>run(f.author,'resource.read',{...args,schoolId:f.other.id}),denied);
  const a=await run(f.author,'notifications.list'),b=await run(f.reviewer,'notifications.list');
  assert.ok(a.some(n=>n.id===f.ownNote.id));assert.ok(!a.some(n=>n.id===f.otherNote.id));assert.ok(b.some(n=>n.id===f.otherNote.id));assert.ok(!b.some(n=>n.id===f.ownNote.id));
  await assert.rejects(()=>run(f.author,'notifications.ack',{id:f.otherNote.id}),denied);
  assert.equal((await run(f.author,'intake.own_status',{id:f.batch.id})).id,f.batch.id);
  await assert.rejects(()=>run(f.reviewer,'intake.own_status',{id:f.batch.id}),denied);
  let replay,pid;
  await pool.$transaction(async tx=>{const c=await challenge(tx);pid=c.pid;replay=signCommand(key,c,identity(f.author),'notifications.list',{});await executeSigned(tx,replay)});
  await assert.rejects(()=>pool.$transaction(async tx=>{assert.equal((await challenge(tx)).pid,pid);await executeSigned(tx,replay)}),denied);
  await assert.rejects(()=>pool.$transaction(async tx=>{const c=await challenge(tx),signed=signCommand(key,c,identity(f.author),'notifications.list',{});await executeSigned(tx,{...signed,envelope:signed.envelope.replace(f.author.subject,f.reviewer.subject)})}),denied);
  await assert.rejects(()=>pool.$transaction(async tx=>{const c=await challenge(tx);await tx.$queryRaw`SELECT set_config('keic.actor_id',${f.reviewer.id},true)`;await executeSigned(tx,signCommand(key,c,identity(f.author),'notifications.ack',{id:f.otherNote.id}))}),denied);
  await assert.rejects(()=>pool.$transaction(async tx=>executeSigned(tx,signCommand(key,await challenge(tx),identity(f.author),'notifications.list',{},Math.floor(Date.now()/1000)-60))),denied);
  await assert.rejects(()=>pool.$transaction(async tx=>{const result=await executeSigned(tx,signCommand(key,await challenge(tx),identity(f.author),'notifications.ack',{id:f.ownNote.id}));assert.equal(result.changed,true);throw Error('rollback rehearsal')}),/rollback rehearsal/);
  assert.equal((await db.notificationRecord.findUniqueOrThrow({where:{id:f.ownNote.id}})).readAt,null);
  assert.equal((await run(f.author,'notifications.ack',{id:f.ownNote.id})).changed,true);
  assert.equal((await run(f.author,'notifications.ack',{id:f.ownNote.id})).changed,false);
  assert.equal((await db.notificationRecord.findUniqueOrThrow({where:{id:f.otherNote.id}})).readAt,null);
  await assert.rejects(()=>run(f.author,'admin.assign',{}),denied);
  const concurrent=await Promise.all(Array.from({length:8},(_,i)=>run(i%2?f.reviewer:f.author,'notifications.list')));
  concurrent.forEach((rows,i)=>assert.ok(rows.some(n=>n.id===(i%2?f.otherNote.id:f.ownNote.id))&&!rows.some(n=>n.id===(i%2?f.ownNote.id:f.otherNote.id))));
  assert.equal((await run(f.author,'identity.me')).id,f.author.id);
  assert.ok((await run(f.author,'identity.assignments')).some(a=>a.id===f.assignment.id));
  assert.ok(!(await run(f.reviewer,'identity.assignments')).some(a=>a.id===f.assignment.id));
  // Reuse existing independently evaluated synthetic model workflow records.
  const draft=await db.governedModelVersion.findFirstOrThrow({where:{state:'DRAFT',evaluation:{authorId:f.author.id}},include:{evaluation:true}});
  const ev=draft.evaluation;
  const authorGrant=await db.roleAssignment.findFirstOrThrow({where:{principalId:f.author.id,institutionId:ev.rootId,organisationId:ev.organisationId,entitlements:{some:{domain:ev.domain,purpose:ev.purpose,sensitivity:'INTERNAL'}},role:{permissions:{some:{permission:{code:'model:read'}}}}}});
  const reviewerGrant=await db.roleAssignment.findFirstOrThrow({where:{principalId:f.reviewer.id,institutionId:ev.rootId,organisationId:ev.organisationId,entitlements:{some:{domain:ev.domain,purpose:ev.purpose,sensitivity:'INTERNAL'}},role:{permissions:{some:{permission:{code:'model:review'}}}}}});
  const scope={assignmentId:authorGrant.id,rootId:ev.rootId,periodId:ev.periodId,domain:ev.domain,purpose:ev.purpose};
  const reviewerScope={...scope,assignmentId:reviewerGrant.id};
  const registers=await run(f.author,'registry.register',scope);assert.ok(registers.some(r=>r.id===draft.id));assert.ok(registers.every(r=>!('card' in r)));
  assert.ok((await run(f.author,'model.register',scope)).some(r=>r.id===ev.id));
  await assert.rejects(()=>run(f.reviewer,'registry.register',scope),denied);
  await assert.rejects(()=>run(f.author,'registry.register',{...scope,rootId:f.other.id}),denied);
  const reject={...reviewerScope,id:draft.id,decision:'reject',expectedRevision:0,cardDigest:draft.cardDigest,rationale:'Independent synthetic rejection'};
  await assert.rejects(()=>run(f.author,'registry.restrict',{...reject,assignmentId:authorGrant.id}),denied);
  await assert.rejects(()=>run(f.reviewer,'registry.restrict',{...reject,decision:'approve'}),denied);
  await assert.rejects(()=>run(f.reviewer,'registry.restrict',{...reject,cardDigest:'0'.repeat(64)}),denied);
  assert.equal((await run(f.reviewer,'registry.restrict',reject)).state,'REJECTED');
  assert.equal((await db.governedModelVersion.findUniqueOrThrow({where:{id:draft.id}})).state,'REJECTED');
  assert.equal(await db.governedModelEvent.count({where:{modelId:draft.id,action:'reject',actorId:f.reviewer.id}}),1);
  await assert.rejects(()=>run(f.reviewer,'registry.restrict',reject),denied);
  // Actual NestJS HTTP route with locally signed synthetic JWTs and the same restricted pool.
  const {NestFactory}=require('@nestjs/core'),{IsolatedModule,makePoolVerifier}=require('../dist/isolated-app'),{generateKeyPair,SignJWT}=require('jose');
  const {publicKey,privateKey}=await generateKeyPair('RS256');
  const verify=makePoolVerifier(f.author.issuer,'keic-pool-test',async()=>publicKey);
  const app=await NestFactory.create(IsolatedModule.configure({verify,execute:(i,o,a)=>runPooledCommand(pool,key,i,o,a)}),{logger:false});
  try{
   app.setGlobalPrefix('api/v1');await app.listen(0,'127.0.0.1');
   const endpoint='http://127.0.0.1:'+app.getHttpServer().address().port+'/api/v1/isolated/commands';
   const token=async(p,amr=['mfa'])=>new SignJWT({amr}).setProtectedHeader({alg:'RS256'}).setIssuer(p.issuer).setSubject(p.subject).setAudience('keic-pool-test').setExpirationTime('5m').sign(privateKey);
   const request=async(t,body)=>fetch(endpoint,{method:'POST',headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:JSON.stringify(body)});
   const a=await token(f.author),b=await token(f.reviewer);
   assert.equal((await request(undefined,{op:'identity.me',args:{}})).status,401);
   assert.equal((await request(await token(f.author,[]),{op:'identity.me',args:{}})).status,401);
   const own=await request(a,{op:'identity.me',args:{}});assert.equal(own.status,201);assert.equal((await own.json()).result.id,f.author.id);
   assert.equal((await request(a,{op:'identity.me',args:{},actor:f.reviewer.id})).status,400);
   assert.equal((await request(b,{op:'resource.read',args})).status,403);
   assert.equal((await request(a,{op:'resource.read',args})).status,201);
  }finally{await app.close();}
  // Disable signing key; a valid previously issued credential cannot bypass revocation.
  await db.$executeRaw`UPDATE keic_private.pool_signing_key SET enabled=false`;
  await assert.rejects(()=>run(f.author,'notifications.list'),denied);
  console.log(JSON.stringify({poolIsolation:true,baseRelationsGranted:grants.length,concurrentAlternatingUsers:8,productionEnabled:false}));
 }finally{await pool?.$disconnect();await db.$executeRaw`DELETE FROM keic_private.pool_signing_key`.catch(()=>{});await db.$disconnect();}
});
