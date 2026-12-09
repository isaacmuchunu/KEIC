// Only disposable development. No live credentials or signing key in source control.
require('dotenv').config();
const {PrismaClient}=require('@prisma/client');
const {assertSyntheticRuntime,assertDatabaseIdentity}=require('../dist/domain/runtime-boundary');
const {role,statements}=require('../lib/database/pooled-gateway.cjs');
async function provision(){
 const cfg=assertSyntheticRuntime(process.env),password=process.env.KEIC_POOL_DB_PASSWORD,key=process.env.KEIC_POOL_SIGNING_KEY;
 if(!/^[a-f0-9]{64}$/.test(password??'')||!/^[a-f0-9]{64}$/.test(key??'')||password===key||[password,key].includes(new URL(process.env.DATABASE_URL).password))throw Error('Independent pool login and signing key required');
 const db=new PrismaClient();
 try{await db.$transaction(async tx=>{
  const [actual]=await tx.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(cfg.databaseName,actual);
  await tx.$executeRawUnsafe("CREATE ROLE keic_pool_gateway LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION CONNECTION LIMIT 16 PASSWORD '"+password+"'");
  await tx.$executeRawUnsafe("ALTER ROLE keic_pool_gateway SET statement_timeout='10s'");
  await tx.$executeRawUnsafe("ALTER ROLE keic_pool_gateway SET idle_in_transaction_session_timeout='15s'");
  for(const sql of statements)await tx.$executeRawUnsafe(sql);
  await tx.$executeRaw`INSERT INTO keic_private.pool_signing_key(singleton,key_bytes,enabled) VALUES(true,decode(${key},'hex'),true)`;
 },{timeout:30000});}finally{await db.$disconnect();}
}
module.exports={provision};
if(require.main===module)provision().then(()=>console.log(JSON.stringify({role,provisioned:true,synthetic:true}))).catch(()=>{console.error('Pool gateway provisioning failed');process.exitCode=1});
