// Reviewed schema deployment only. No seed, runtime role activation, or destructive schema reset.
require('dotenv').config();
const {PrismaClient}=require('@prisma/client'),{migrationCandidate,writeCandidate}=require('./migration-candidate.cjs'),{migrationTarget}=require('../lib/database/migration-target.cjs');
const fs=require('node:fs'),{createHash}=require('node:crypto'),{spawnSync}=require('node:child_process'),path=require('node:path');
const sha=s=>createHash('sha256').update(s).digest('hex');
async function deploy(){
 const target=migrationTarget(process.env),db=new PrismaClient({datasourceUrl:target.url});
 try{
  const [role]=await db.$queryRaw`SELECT current_database() AS db,current_schema() AS schema,current_user::text AS login,session_user::text AS session,rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication AS privileged,pg_has_role((SELECT datdba FROM pg_database WHERE datname=current_database()),'MEMBER') AS owns,COALESCE((SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),false) AS tls FROM pg_roles WHERE rolname=current_user`;
  if(!role||role.db!==target.name||role.schema!=='public'||role.login!=='keic_prod_migrator'||role.session!==role.login||role.privileged||!role.owns||target.mode==='APPROVED_SCHEMA_ONLY'&&!role.tls)throw Error('Migration role or target failed verification');
  const c=migrationCandidate(),expected=[c,...c.subsequent];
  const manifest=expected.map(m=>({name:m.id,sha256:m.sha256}));
  const tables=await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`;
  const [publicAccess]=await db.$queryRaw`SELECT EXISTS(SELECT 1 FROM pg_database d,LATERAL aclexplode(COALESCE(d.datacl,acldefault('d',d.datdba))) a WHERE d.datname=current_database() AND a.grantee=0 AND a.privilege_type='CONNECT') AS allowed`;
  if(publicAccess.allowed)throw Error('Public database connections must be revoked');
  if(tables.length&&!tables.some(t=>t.tablename==='_prisma_migrations'))throw Error('Untracked existing schema');
  async function history(){
   const [exists]=await db.$queryRaw`SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS found`;
   if(!exists.found)return [];
   const rows=await db.$queryRaw`SELECT migration_name AS name,checksum,finished_at IS NOT NULL AS finished,rolled_back_at IS NOT NULL AS rolled_back FROM public."_prisma_migrations" ORDER BY migration_name`;
   if(rows.length>manifest.length||rows.some((r,i)=>!r.finished||r.rolled_back||r.name!==manifest[i].name||r.checksum!==manifest[i].sha256))throw Error('Unreviewed or failed migration history');
   return rows;
  }
  const previous=await history();
  const root=path.join('prisma','migrations');
  if(!fs.existsSync(root))writeCandidate(c);
  const dirs=fs.readdirSync(root).sort();if(JSON.stringify(dirs)!==JSON.stringify([...manifest.map(m=>m.name),'migration_lock.toml'].sort()))throw Error('Unreviewed migration directories');
  for(const m of manifest){const file=path.join(root,m.name,'migration.sql');if(!fs.lstatSync(file).isFile()||fs.lstatSync(file).isSymbolicLink()||sha(fs.readFileSync(file))!==m.sha256)throw Error('Migration content mismatch');}
  if(fs.readFileSync(path.join(root,'migration_lock.toml'),'utf8')!=='provider = "postgresql"\n')throw Error('Unexpected migration provider');
  const r=spawnSync(process.execPath,[require.resolve('prisma/build/index.js'),'migrate','deploy'],{encoding:'utf8',timeout:180000,env:{...process.env,DATABASE_URL:target.url}});
  if(r.status!==0)throw Error('Reviewed schema deployment failed');
  const applied=await history();if(applied.length!==manifest.length)throw Error('Migration history incomplete');
  return {mode:target.mode,applied:applied.length,previouslyApplied:previous.length,manifest,productionEnabled:false,seeded:false};
 }finally{await db.$disconnect();}
}
module.exports={deploy};
if(require.main===module)deploy().then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('Schema deployment refused or failed; credentials and server details omitted');process.exitCode=1});
