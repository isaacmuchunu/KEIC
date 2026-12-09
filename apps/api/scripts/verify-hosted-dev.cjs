// Explicit fresh Prisma Postgres development initialization. No reset or db push.
const {PrismaClient}=require('@prisma/client'),{spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {migrationCandidate,writeCandidate}=require('./migration-candidate.cjs');
const {assertDevelopmentRuntime,assertDatabaseIdentity,isHostedDev}=require('../dist/domain/runtime-boundary');
const {markerId,hostedBinding,assertHostedDevDatabase}=require('../dist/domain/hosted-dev');
const hash=b=>createHash('sha256').update(b).digest('hex');
async function verifyHosted(){
 const cfg=assertDevelopmentRuntime(process.env);if(!isHostedDev(process.env))throw Error('Hosted profile required');
 const candidate=migrationCandidate(),expected=[candidate,...candidate.subsequent],root=path.join('prisma','migrations');
 const db=new PrismaClient();
 try{
  const [actual]=await db.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(cfg.databaseName,actual);
  const rows=await db.$queryRaw`SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f')`;
  const functions=await db.$queryRaw`SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e')`;
  const other=await db.$queryRaw`SELECT nspname FROM pg_namespace WHERE nspname NOT IN ('public','information_schema') AND nspname NOT LIKE 'pg_%' AND EXISTS(SELECT 1 FROM pg_class c WHERE c.relnamespace=pg_namespace.oid AND c.relkind IN ('r','p','v','m','S','f'))`;
  if(rows.length||functions.length||other.length)throw Error('Hosted database must be a fresh dedicated development database; never reset existing data');
  if(!fs.existsSync(root))writeCandidate(candidate);
  const names=fs.readdirSync(root).sort();
  if(JSON.stringify(names)!==JSON.stringify([...expected.map(m=>m.id),'migration_lock.toml'].sort()))throw Error('Unreviewed migration directory');
  if(fs.readFileSync(path.join(root,'migration_lock.toml'),'utf8')!=='provider = "postgresql"\n')throw Error('Migration provider mismatch');
  for(const m of expected){const file=path.join(root,m.id,'migration.sql');if(!fs.lstatSync(file).isFile()||hash(fs.readFileSync(file))!==m.sha256)throw Error('Migration digest mismatch');}
  const r=spawnSync(process.execPath,[require.resolve('prisma/build/index.js'),'migrate','deploy'],{encoding:'utf8',timeout:180000,env:process.env});
  if(r.status!==0)throw Error('Hosted migration deploy failed; inspect provider permissions and migration status; do not reset');
  const history=await db.$queryRaw`SELECT migration_name AS name,checksum,finished_at IS NOT NULL AS finished,rolled_back_at IS NOT NULL AS rolled_back FROM public."_prisma_migrations" ORDER BY migration_name`;
  if(history.length!==expected.length||history.some((m,i)=>!m.finished||m.rolled_back||m.name!==expected[i].id||m.checksum!==expected[i].sha256))throw Error('Hosted migration history mismatch');
  await db.auditEvent.create({data:{id:markerId,actor:'SYSTEM:HOSTED-DEV',action:'hosted.dev.bind',target:'postgres',detail:{binding:hostedBinding(process.env),synthetic:true}}});
  await assertHostedDevDatabase(db,process.env);
  console.log(JSON.stringify({status:'deployed',migrations:expected.length,synthetic:true,databaseProfile:'PRISMA_HOSTED_DEV',databaseRoleIsolation:false,productionEnabled:false}));
 }finally{await db.$disconnect();}
}
module.exports={verifyHosted};
