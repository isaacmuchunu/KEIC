require('dotenv').config();
const {PrismaClient}=require('@prisma/client');
(async()=>{
 if(!process.env.DATABASE_URL) throw Error('Set DATABASE_URL locally');
 const db=new PrismaClient();
 try {
  const server=await db.$queryRaw`SELECT current_setting('server_version') AS version, current_setting('max_connections') AS max_connections, current_setting('transaction_read_only') AS read_only`;
  const extensions=await db.$queryRaw`SELECT name, installed_version, default_version FROM pg_available_extensions WHERE name IN ('postgis','btree_gist','pgcrypto') ORDER BY name`;
  const privileges=await db.$queryRaw`SELECT has_schema_privilege(current_user,'public','CREATE') AS schema_create, has_database_privilege(current_user,current_database(),'CREATE') AS database_create`;
  console.log(JSON.stringify({server,extensions,privileges,note:'Read-only capability inspection; availability does not prove permission to install extensions, pooling compatibility, RLS enforcement or migration replay.'},null,2));
 } finally {await db.$disconnect();}
})().catch(()=>{console.error('Database capability check failed. Check local connection and database permissions; credentials omitted.');process.exitCode=1;});
