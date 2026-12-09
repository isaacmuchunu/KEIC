// One-shot isolated disposable provisioning; no runtime credential shared with owner.
require('dotenv').config();
const {PrismaClient}=require('@prisma/client');
const {assertSyntheticRuntime,assertDatabaseIdentity}=require('../dist/domain/runtime-boundary');
const {role,statements}=require('../lib/database/materialiser-role.cjs');
async function provision(){
 const cfg=assertSyntheticRuntime(process.env),password=process.env.KEIC_WORKER_DB_PASSWORD;
 if(!password||!/^[a-f0-9]{48,128}$/.test(password))throw Error('Independent hex worker secret required');
 const owner=new URL(process.env.DATABASE_URL);
 if(owner.password===password)throw Error('Credentials must differ');
 const db=new PrismaClient();
 try{await db.$transaction(async tx=>{
  const [actual]=await tx.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(cfg.databaseName,actual);
  const [existing]=await tx.$queryRaw`SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=${role}) AS found`;
  if(existing.found)throw Error('Role already exists; independent provisioning required');
  await tx.$executeRawUnsafe("CREATE ROLE keic_materialiser LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION CONNECTION LIMIT 12 PASSWORD '"+password+"'");
  await tx.$executeRawUnsafe("ALTER ROLE keic_materialiser SET statement_timeout='95s'");
  await tx.$executeRawUnsafe("ALTER ROLE keic_materialiser SET lock_timeout='5s'");
  await tx.$executeRawUnsafe("ALTER ROLE keic_materialiser SET idle_in_transaction_session_timeout='100s'");
  await tx.$executeRawUnsafe("ALTER ROLE keic_materialiser SET search_path=public,pg_catalog");
  for(const sql of statements)await tx.$executeRawUnsafe(sql);
 },{timeout:30000});}finally{await db.$disconnect();}
}
module.exports={provision};
if(require.main===module)provision().then(()=>console.log(JSON.stringify({role,provisioned:true,synthetic:true}))).catch(()=>{console.error('Materialiser provisioning refused or failed');process.exitCode=1});
