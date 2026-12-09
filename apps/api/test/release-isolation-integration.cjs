const {test}=require('node:test'),assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client');
const {assertSyntheticRuntime,assertDatabaseIdentity}=require('../dist/domain/runtime-boundary');
const {inspect}=require('../scripts/db-assurance.cjs');
const db=new PrismaClient();
test('restricted intake reader is not owner, cannot access other intake records or unrelated tables, and cannot write',async()=>{try{
 const cfg=assertSyntheticRuntime(process.env);assert.equal(cfg.databaseName,'keic_ci');
 const [id]=await db.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(cfg.databaseName,id);
 // Disposable CI-only separate NOLOGIN role; never grants membership to an application account.
 await db.$executeRawUnsafe('CREATE ROLE keic_assurance_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS');
 await db.$executeRawUnsafe('GRANT USAGE ON SCHEMA public TO keic_assurance_reader');
 await db.$executeRawUnsafe('GRANT SELECT ON "ImportBatch","RawImportRecord","ValidationIssue" TO keic_assurance_reader');
 const batch=await db.importBatch.findFirstOrThrow();
 await db.$transaction(async tx=>{
  await tx.$executeRawUnsafe('SET LOCAL ROLE keic_assurance_reader');
  const [role]=await tx.$queryRaw`SELECT rolsuper AS superuser,rolbypassrls AS bypass FROM pg_roles WHERE rolname=current_user`;assert.equal(role.superuser,false);assert.equal(role.bypass,false);
  assert.equal(await tx.importBatch.count(),0);
  await tx.$queryRaw`SELECT set_config('keic.actor_id',${batch.submittedBy},true)`;
  assert.ok(await tx.importBatch.count()>0);
  assert.equal(await tx.importBatch.count({where:{submittedBy:{not:batch.submittedBy}}}),0);
  await tx.$queryRaw`SELECT set_config('keic.actor_id','unrelated-assurance-actor',true)`;
  assert.equal(await tx.importBatch.count(),0);assert.equal(await tx.rawImportRecord.count(),0);assert.equal(await tx.validationIssue.count(),0);
  const privileges=await tx.$queryRaw`SELECT c.relname::text AS name,has_table_privilege(c.oid,'SELECT') AS readable,has_table_privilege(c.oid,'INSERT') OR has_table_privilege(c.oid,'UPDATE') OR has_table_privilege(c.oid,'DELETE') AS writable FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'`;
  assert.deepEqual(privileges.filter(x=>x.readable).map(x=>x.name).sort(),['ImportBatch','RawImportRecord','ValidationIssue']);
  assert.ok(privileges.every(x=>!x.writable));
 });
 // Actual denied operations use separate transactions because PostgreSQL aborts on privilege error.
 for(const query of ['SELECT count(*) FROM "Principal"','SELECT count(*) FROM "FactRevision"','SELECT count(*) FROM "AuditEvent"','UPDATE "ImportBatch" SET "purpose"=\'tamper\' WHERE false']){
  await assert.rejects(()=>db.$transaction(async tx=>{await tx.$executeRawUnsafe('SET LOCAL ROLE keic_assurance_reader');await tx.$queryRawUnsafe(query);}),e=>e.code==='P2010'&&e.meta?.code==='42501');
 }
 const report=await inspect();assert.equal(report.productionEnabled,false);assert.equal(report.counts.rls,3);assert.ok(report.gaps.includes('RUNTIME_OWNS_TABLES'));assert.equal(report.status,'REVIEW_REQUIRED');
 }finally{
 await db.$executeRawUnsafe('DROP OWNED BY keic_assurance_reader').catch(()=>{});
 await db.$executeRawUnsafe('DROP ROLE IF EXISTS keic_assurance_reader').catch(()=>{});
 await db.$disconnect();
 }});
