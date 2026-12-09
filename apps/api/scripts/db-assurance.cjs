// Disposable CI only; no role changes, secrets, or data payloads in output.
require('dotenv').config();
const {PrismaClient}=require('@prisma/client'),{assertSyntheticRuntime,assertDatabaseIdentity}=require('../dist/domain/runtime-boundary');
async function inspect(){
 const cfg=assertSyntheticRuntime(process.env),db=new PrismaClient();
 try{return await db.$transaction(async tx=>{
  await tx.$executeRaw`SET TRANSACTION READ ONLY`;
  await tx.$executeRaw`SET LOCAL statement_timeout='10s'`;
  const [id]=await tx.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(cfg.databaseName,id);
  const [role]=await tx.$queryRaw`SELECT rolsuper AS superuser,rolbypassrls AS "bypassRls",rolcreaterole AS "createRole",rolcreatedb AS "createDb" FROM pg_roles WHERE rolname=current_user`;
  const tables=await tx.$queryRaw`SELECT c.relname::text AS name,c.relrowsecurity AS rls,c.relforcerowsecurity AS "forcedRls",pg_has_role(c.relowner,'USAGE') AS owner,has_table_privilege(c.oid,'SELECT') AS "canSelect",has_table_privilege(c.oid,'INSERT') AS "canInsert",has_table_privilege(c.oid,'UPDATE') AS "canUpdate",has_table_privilege(c.oid,'DELETE') AS "canDelete" FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname`;
  const indexes=await tx.$queryRaw`SELECT indexname AS name FROM pg_indexes WHERE schemaname='public' AND indexname IN ('ImportBatch_submittedBy_domain_purpose_createdAt_idx','PublicationEntry_factId_logicalKey_idx') ORDER BY indexname`;
  if(indexes.length!==2)throw Error('Missing reviewed indexes');
  const gaps=[...(role.superuser||role.bypassRls?['EFFECTIVE_RLS_BYPASS']:[]),...(tables.some(t=>t.owner)?['RUNTIME_OWNS_TABLES']:[]),...(tables.some(t=>!t.rls&&t.canSelect)?['READABLE_TABLES_WITHOUT_RLS_REVIEW']:[])];
  return {scope:'SYNTHETIC_CONNECTED_ROLE_INVENTORY',productionEnabled:false,role,tables,indexes:indexes.map(i=>i.name),counts:{tables:tables.length,rls:tables.filter(t=>t.rls).length,forcedRls:tables.filter(t=>t.forcedRls).length,owned:tables.filter(t=>t.owner).length},gaps,status:gaps.length?'REVIEW_REQUIRED':'ROLE_INVENTORY_ONLY'};
 },{timeout:20000});}finally{await db.$disconnect();}
}
module.exports={inspect};
if(require.main===module)inspect().then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{console.error('Database assurance inventory failed');process.exitCode=1});
