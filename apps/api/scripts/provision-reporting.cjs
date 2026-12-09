// Disposable database role bootstrap; no application activation or production credentials.
require('dotenv').config();
const {PrismaClient}=require('@prisma/client');
const {assertSyntheticRuntime,assertDatabaseIdentity}=require('../dist/domain/runtime-boundary');
const {statements}=require('../lib/database/reporting-role.cjs');
async function provisionReporting(){
 const cfg=assertSyntheticRuntime(process.env),db=new PrismaClient();
 try{await db.$transaction(async tx=>{
  const [id]=await tx.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(cfg.databaseName,id);
  const [worker]=await tx.$queryRaw`SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='keic_materialiser') AS found`;if(!worker.found)throw Error('Materialiser boundary must be provisioned first');
  for(const statement of statements)await tx.$executeRawUnsafe(statement);
 },{timeout:30000});}finally{await db.$disconnect();}
}
module.exports={provisionReporting};
if(require.main===module)provisionReporting().then(()=>console.log(JSON.stringify({reportingBoundary:true,synthetic:true}))).catch(()=>{console.error('Reporting boundary provisioning refused or failed');process.exitCode=1;});
