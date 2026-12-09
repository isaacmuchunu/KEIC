// Production remains disabled. Hosted development is a separate explicitly weaker boundary.
export const syntheticFlags=['KEIC_SYNTHETIC_IMPORTS','KEIC_SYNTHETIC_PUBLICATION','KEIC_SYNTHETIC_WORKER','KEIC_SYNTHETIC_RISK','KEIC_SYNTHETIC_QA','KEIC_SYNTHETIC_REPORTS','KEIC_SYNTHETIC_FORECAST','KEIC_SYNTHETIC_SCENARIOS'] as const;
export function isHostedDev(env:NodeJS.ProcessEnv){return env.KEIC_DB_PROFILE==='PRISMA_HOSTED_DEV';}
function assertRuntime(env:NodeJS.ProcessEnv,allowHosted:boolean){
 if(env.NODE_ENV==='production'||env.KEIC_RELEASE_MODE==='PRODUCTION')throw Error('Production activation is disabled');
 if(env.KEIC_RELEASE_MODE&&env.KEIC_RELEASE_MODE!=='SYNTHETIC')throw Error('Unknown release mode');
 const hosted=isHostedDev(env);
 if(env.KEIC_DB_PROFILE&&env.KEIC_DB_PROFILE!=='LOCAL'&&!hosted)throw Error('Unknown database profile');
 if(hosted&&(!allowHosted||env.KEIC_HOSTED_DEV_ACK!=='SYNTHETIC_ONLY' || !/^[a-f0-9]{64}$/.test(env.KEIC_HOSTED_DEV_TOKEN??'')||env.NODE_ENV!=='development'||env.KEIC_RELEASE_MODE!=='SYNTHETIC'))throw Error('Hosted synthetic development not authorised');
 const name=env.KEIC_DISPOSABLE_DB_NAME;
 if(env.KEIC_DISPOSABLE_DB!=='YES'||!name||!(hosted?name==='postgres':/^keic_[a-z0-9_]{1,48}$/.test(name)))throw Error('Explicit disposable database required');
 let db:URL;try{db=new URL(env.DATABASE_URL??'');}catch{throw Error('Invalid database configuration');}
 if(hosted){
  const keys=[...db.searchParams.keys()];
  if(!['postgres:','postgresql:'].includes(db.protocol)||db.hostname!=='db.prisma.io'||db.port!=='5432'||db.pathname!=='/postgres'||!db.username||!db.password||db.hash||db.searchParams.get('sslmode')!=='require'||db.searchParams.get('sslaccept')!=='strict'||(db.searchParams.get('schema')??'public')!=='public'||keys.some(k=>!['schema','sslmode','sslaccept','connection_limit','pool_timeout','connect_timeout'].includes(k))||new Set(keys).size!==keys.length)throw Error('Hosted development requires Prisma Postgres direct TLS connection');
  if(env.CORS_ORIGIN&&env.CORS_ORIGIN!=='http://127.0.0.1:5173'&&env.CORS_ORIGIN!=='http://localhost:5173')throw Error('Hosted development requires local browser origin');
  if(env.KEIC_SYNTHETIC_RISK==='true')throw Error('Hosted risk worker is unsupported');
 }else if(!['postgres:','postgresql:'].includes(db.protocol)||!['localhost','127.0.0.1','[::1]','db'].includes(db.hostname)||db.pathname!=='/'+name||db.hash||db.searchParams.getAll('schema').length>1||(db.searchParams.get('schema')??'public')!=='public'||[...db.searchParams.keys()].some(k=>!['schema','sslmode','connection_limit','pool_timeout','connect_timeout'].includes(k)))throw Error('Non-disposable database configuration');
 if(syntheticFlags.some(k=>env[k]!==undefined&&!['true','false'].includes(env[k]!)))throw Error('Invalid synthetic feature flag');
 const identity=[env.OIDC_ISSUER,env.OIDC_AUDIENCE,env.OIDC_JWKS_URL];
 if(identity.some(Boolean)){
  if(!identity.every(Boolean)||env.OIDC_REQUIRE_MFA!=='true')throw Error('Incomplete identity or MFA configuration');
  for(const raw of [identity[0],identity[2]]){let u:URL;try{u=new URL(raw!);}catch{throw Error('Invalid identity configuration');}if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search)throw Error('Invalid identity configuration');}
 }
 if(env.KEIC_ANALYTICS_URL){let u:URL;try{u=new URL(env.KEIC_ANALYTICS_URL);}catch{throw Error('Invalid parser configuration');}if(!['http:','https:'].includes(u.protocol)||!['localhost','127.0.0.1','analytics'].includes(u.hostname)||u.username||u.password||u.hash||u.search||u.pathname!=='/'||!env.KEIC_ANALYTICS_TOKEN||env.KEIC_ANALYTICS_TOKEN.length<32)throw Error('Invalid private parser configuration');}
 return {mode:'SYNTHETIC' as const,databaseName:name,identityConfigured:identity.every(Boolean),parserConfigured:!!env.KEIC_ANALYTICS_URL,productionEnabled:false as const};
}
export function assertSyntheticRuntime(env:NodeJS.ProcessEnv){return assertRuntime(env,false);}
export function assertDevelopmentRuntime(env:NodeJS.ProcessEnv){return assertRuntime(env,true);}
export function assertDatabaseIdentity(expected:string,actual:{name:string;schema:string}){
 if(actual.name!==expected||actual.schema!=='public')throw Error('Database identity mismatch');
}
