// Disposable-only trusted service account. No production authority is granted.
require('dotenv').config();
const {PrismaClient}=require('@prisma/client');
const {assertSyntheticRuntime,assertDatabaseIdentity}=require('../dist/domain/runtime-boundary');
const {role,statements}=require('../lib/database/api-role.cjs');
async function provision(){
 const cfg=assertSyntheticRuntime(process.env),password=process.env.KEIC_API_DB_PASSWORD;
 if(!password||!/^[a-f0-9]{48,128}$/.test(password)||[new URL(process.env.DATABASE_URL).password,process.env.KEIC_WORKER_DB_PASSWORD].includes(password))throw Error('Independent API database secret required');
 const db=new PrismaClient();
 try{await db.$transaction(async tx=>{
  const [id]=await tx.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(cfg.databaseName,id);
  const [existing]=await tx.$queryRaw`SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=${role}) AS found`;if(existing.found)throw Error('API role already exists');
  await tx.$executeRawUnsafe("CREATE ROLE keic_api_synthetic LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION CONNECTION LIMIT 24 PASSWORD '"+password+"'");
  for(const sql of ["ALTER ROLE keic_api_synthetic SET statement_timeout='65s'","ALTER ROLE keic_api_synthetic SET lock_timeout='5s'","ALTER ROLE keic_api_synthetic SET idle_in_transaction_session_timeout='70s'","ALTER ROLE keic_api_synthetic SET search_path=public,pg_catalog",...statements])await tx.$executeRawUnsafe(sql);
 },{timeout:30000});}finally{await db.$disconnect();}
}
module.exports={provision};
if(require.main===module)provision().then(()=>console.log(JSON.stringify({role,provisioned:true,synthetic:true}))).catch(()=>{console.error('API identity provisioning refused or failed');process.exitCode=1});
