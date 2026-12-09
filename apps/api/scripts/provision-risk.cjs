require('dotenv').config();
const {PrismaClient}=require('@prisma/client');
const {assertSyntheticRuntime,assertDatabaseIdentity}=require('../dist/domain/runtime-boundary');
const {role,statements}=require('../lib/database/risk-role.cjs');
async function provision(){
 const cfg=assertSyntheticRuntime(process.env),secret=process.env.KEIC_RISK_WORKER_DB_PASSWORD;
 if(!secret||!/^[a-f0-9]{48,128}$/.test(secret)||[new URL(process.env.DATABASE_URL).password,process.env.KEIC_API_DB_PASSWORD,process.env.KEIC_WORKER_DB_PASSWORD].includes(secret))throw Error('Independent risk worker secret required');
 const db=new PrismaClient();
 try{await db.$transaction(async tx=>{
  const [id]=await tx.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(cfg.databaseName,id);
  const [r]=await tx.$queryRaw`SELECT count(*)::int AS n FROM pg_roles WHERE rolname IN ('keic_api_synthetic','keic_materialiser')`;if(r.n!==2)throw Error('Provision API and materialiser first');
  await tx.$executeRawUnsafe("CREATE ROLE keic_risk_evaluator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION CONNECTION LIMIT 8 PASSWORD '"+secret+"'");
  for(const sql of ["ALTER ROLE keic_risk_evaluator SET statement_timeout='95s'","ALTER ROLE keic_risk_evaluator SET lock_timeout='5s'","ALTER ROLE keic_risk_evaluator SET idle_in_transaction_session_timeout='100s'","ALTER ROLE keic_risk_evaluator SET search_path=public,pg_catalog",...statements])await tx.$executeRawUnsafe(sql);
 },{timeout:30000});}finally{await db.$disconnect();}
}
if(require.main===module)provision().then(()=>console.log(JSON.stringify({role,provisioned:true,synthetic:true}))).catch(()=>{console.error('Risk evaluator provisioning refused or failed');process.exitCode=1});
module.exports={provision};
