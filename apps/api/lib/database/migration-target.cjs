// Schema deployment never accepts the application's DATABASE_URL or a synthetic owner.
function migrationTarget(env){
 const mode=env.KEIC_SCHEMA_DEPLOY_MODE,name=env.KEIC_SCHEMA_DATABASE_NAME;
 if(!['DISPOSABLE_REHEARSAL','APPROVED_SCHEMA_ONLY'].includes(mode)||!name||!/^keic_[a-z0-9_]{1,48}$/.test(name))throw Error('Explicit schema-only target required');
 const u=new URL(env.KEIC_SCHEMA_DATABASE_URL??'');
 if(!['postgresql:','postgres:'].includes(u.protocol)||u.username!=='keic_prod_migrator'||!u.password||u.pathname!=='/'+name||u.hash||u.searchParams.getAll('schema').length>1||(u.searchParams.get('schema')??'public')!=='public'||[...u.searchParams.keys()].some(k=>!['schema','sslmode','sslaccept','sslcert','connect_timeout','connection_limit'].includes(k))||[...new Set(u.searchParams.keys())].some(k=>u.searchParams.getAll(k).length!==1))throw Error('Invalid dedicated migration connection');
 if(env.DATABASE_URL===env.KEIC_SCHEMA_DATABASE_URL)throw Error('Migration and runtime connections must differ');
 if(mode==='DISPOSABLE_REHEARSAL'){
  if(env.KEIC_DISPOSABLE_DB!=='YES'||name!=='keic_migration_ci'||!['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw Error('Invalid disposable rehearsal target');
 }else{
  if(env.KEIC_DISPOSABLE_DB==='YES'||name.includes('synthetic')||name.endsWith('_ci')||['localhost','127.0.0.1','[::1]','db'].includes(u.hostname)||u.searchParams.get('sslmode')!=='require'||u.searchParams.get('sslaccept')!=='strict'||env.KEIC_SCHEMA_CHANGE_APPROVAL!=='YES')throw Error('Approved remote TLS schema-only deployment required');
 }
 return {mode,name,url:u.href};
}
module.exports={migrationTarget};
