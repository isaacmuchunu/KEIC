// This release has no production activation path. Do not extend the allowlist to hosted databases.
export const syntheticFlags=['KEIC_SYNTHETIC_IMPORTS','KEIC_SYNTHETIC_PUBLICATION','KEIC_SYNTHETIC_WORKER','KEIC_SYNTHETIC_RISK','KEIC_SYNTHETIC_QA','KEIC_SYNTHETIC_REPORTS','KEIC_SYNTHETIC_FORECAST','KEIC_SYNTHETIC_SCENARIOS'] as const;
export function assertSyntheticRuntime(env:NodeJS.ProcessEnv){
 if(env.NODE_ENV==='production'||env.KEIC_RELEASE_MODE==='PRODUCTION')throw Error('Production activation is disabled');
 if(env.KEIC_RELEASE_MODE&&env.KEIC_RELEASE_MODE!=='SYNTHETIC')throw Error('Unknown release mode');
 const name=env.KEIC_DISPOSABLE_DB_NAME;
 if(env.KEIC_DISPOSABLE_DB!=='YES'||!name||!/^keic_[a-z0-9_]{1,48}$/.test(name))throw Error('Explicit disposable database required');
 let db:URL;try{db=new URL(env.DATABASE_URL??'');}catch{throw Error('Invalid database configuration');}
 if(!['postgres:','postgresql:'].includes(db.protocol)||!['localhost','127.0.0.1','[::1]','db'].includes(db.hostname)||db.pathname!=='/'+name||db.hash||db.searchParams.getAll('schema').length>1||(db.searchParams.get('schema')??'public')!=='public'||[...db.searchParams.keys()].some(k=>!['schema','sslmode','connection_limit','pool_timeout','connect_timeout'].includes(k)))throw Error('Non-disposable database configuration');
 if(syntheticFlags.some(k=>env[k]!==undefined&&!['true','false'].includes(env[k]!)))throw Error('Invalid synthetic feature flag');
 const identity=[env.OIDC_ISSUER,env.OIDC_AUDIENCE,env.OIDC_JWKS_URL];
 if(identity.some(Boolean)){
  if(!identity.every(Boolean)||env.OIDC_REQUIRE_MFA!=='true')throw Error('Incomplete identity or MFA configuration');
  for(const raw of [identity[0],identity[2]]){let u:URL;try{u=new URL(raw!);}catch{throw Error('Invalid identity configuration');}if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search)throw Error('Invalid identity configuration');}
 }
 if(env.KEIC_ANALYTICS_URL){let u:URL;try{u=new URL(env.KEIC_ANALYTICS_URL);}catch{throw Error('Invalid parser configuration');}if(!['http:','https:'].includes(u.protocol)||!['localhost','127.0.0.1','analytics'].includes(u.hostname)||u.username||u.password||u.hash||u.search||u.pathname!=='/'||!env.KEIC_ANALYTICS_TOKEN||env.KEIC_ANALYTICS_TOKEN.length<32)throw Error('Invalid private parser configuration');}
 return {mode:'SYNTHETIC' as const,databaseName:name,identityConfigured:identity.every(Boolean),parserConfigured:!!env.KEIC_ANALYTICS_URL,productionEnabled:false as const};
}
export function assertDatabaseIdentity(expected:string,actual:{name:string;schema:string}){
 if(actual.name!==expected||actual.schema!=='public')throw Error('Database identity mismatch');
}
