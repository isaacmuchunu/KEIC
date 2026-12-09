const {test}=require('node:test'),assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),{randomBytes}=require('node:crypto');
const {assertSyntheticRuntime,assertDatabaseIdentity}=require('../dist/domain/runtime-boundary');
const {assertMaterialiserRole}=require('../dist/domain/service-role');
const fixture=require('../lib/synthetic/database-role-fixture.cjs');
const db=new PrismaClient();
const denied=e=>e.code==='P2010'&&e.meta?.code==='42501';
test('database-authenticated read gateway: direct and geographic assignment, forged actor denied, no raw access, expiry and revocation',async()=>{
 let reader,worker;
 try{
  const cfg=assertSyntheticRuntime(process.env);assert.equal(cfg.databaseName,'keic_ci');
  const [id]=await db.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(cfg.databaseName,id);
  const workerUrl=new URL(process.env.DATABASE_URL);workerUrl.username='keic_materialiser';workerUrl.password=process.env.KEIC_WORKER_DB_PASSWORD;
  worker=new PrismaClient({datasourceUrl:workerUrl.href});await assertMaterialiserRole(worker);
  const {school,other,principal,assignment,geo,outside,row}=await fixture(db,worker);
  const password=randomBytes(32).toString('hex');
  await db.$executeRawUnsafe("CREATE ROLE keic_report_test LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION CONNECTION LIMIT 3 PASSWORD '"+password+"'");
  await db.$executeRawUnsafe('GRANT keic_report_reader TO keic_report_test');
  await db.$executeRaw`INSERT INTO keic_private.report_identity(role_oid,login_name,principal_id,expires_at) SELECT oid,rolname,${principal.id},CURRENT_TIMESTAMP+INTERVAL '1 hour' FROM pg_roles WHERE rolname='keic_report_test'`;
  const url=new URL(process.env.DATABASE_URL);url.username='keic_report_test';url.password=password;
  reader=new PrismaClient({datasourceUrl:url.href});
  const read=(a=assignment.id,s=school.id,domain='WORKFORCE',purpose='DEMO',metric='teacher_coverage',client=reader)=>client.$queryRaw`SELECT keic_reporting.resource_indicator(${a},${s},${row.periodId},${row.publication.version}::int,${domain},${purpose},${metric},1,${row.dimensionKey}) AS result`;
  assert.ok(row.value.equals((await read())[0].result.value));
  assert.equal((await read(geo.id))[0].result.institutionId,school.id);
  assert.equal((await read(geo.id,other.id))[0].result.institutionId,other.id);
  await assert.rejects(()=>read(assignment.id,other.id),denied);
  await assert.rejects(()=>read(outside.id),denied);
  await assert.rejects(()=>read(assignment.id,school.id,'LEARNERS','DEMO','reported_enrolment'),denied);
  await assert.rejects(()=>read(assignment.id,school.id,'WORKFORCE','UNAPPROVED'),denied);
  for(const q of ['SELECT * FROM public."Principal"','SELECT * FROM public."FactRevision"','SELECT * FROM keic_private.report_identity','UPDATE public."RoleAssignment" SET "revokedAt"=NULL WHERE false','SET ROLE keic_report_executor'])await assert.rejects(()=>reader.$executeRawUnsafe(q),denied);
  await reader.$transaction(async tx=>{
   await tx.$queryRaw`SELECT set_config('keic.actor_id',${outside.principalId},true)`;
   await assert.rejects(()=>read(outside.id,school.id,'WORKFORCE','DEMO','teacher_coverage',tx),denied);
  }).catch(e=>{if(!denied(e)&&e.code!=='P2028')throw e});
  await db.$executeRaw`UPDATE keic_private.report_identity SET expires_at=CURRENT_TIMESTAMP-INTERVAL '1 second' WHERE login_name='keic_report_test'`;
  await assert.rejects(()=>read(),denied);
  await db.$executeRaw`UPDATE keic_private.report_identity SET expires_at=CURRENT_TIMESTAMP+INTERVAL '1 hour',revoked_at=CURRENT_TIMESTAMP WHERE login_name='keic_report_test'`;
  await assert.rejects(()=>read(),denied);
 }finally{await reader?.$disconnect();await worker?.$disconnect();
  await db.$executeRaw`DELETE FROM keic_private.report_identity WHERE login_name='keic_report_test'`.catch(()=>{});
  await db.$executeRawUnsafe('DROP ROLE IF EXISTS keic_report_test').catch(()=>{});
  await db.$disconnect();
 }
});
