const {test}=require('node:test'),assert=require('node:assert/strict');
const {assertDevelopmentRuntime,assertSyntheticRuntime}=require('../dist/domain/runtime-boundary');
const {hostedBinding,checkHostedBinding,markerId}=require('../dist/domain/hosted-dev');
const env={NODE_ENV:'development',KEIC_RELEASE_MODE:'SYNTHETIC',KEIC_DB_PROFILE:'PRISMA_HOSTED_DEV',KEIC_HOSTED_DEV_ACK:'SYNTHETIC_ONLY',KEIC_HOSTED_DEV_TOKEN:'a'.repeat(64),KEIC_DISPOSABLE_DB:'YES',KEIC_DISPOSABLE_DB_NAME:'postgres',DATABASE_URL:'postgresql://example:example@db.prisma.io:5432/postgres?sslmode=require&sslaccept=strict&connection_limit=4'};
test('hosted development opt-in is exact, TLS verified, no local or production role activation',()=>{
 assert.equal(assertDevelopmentRuntime(env).databaseName,'postgres');
 assert.throws(()=>assertSyntheticRuntime(env));
 for(const patch of [{NODE_ENV:'production'},{NODE_ENV:undefined},{KEIC_RELEASE_MODE:'PRODUCTION'},{KEIC_DB_PROFILE:'LOCAL'},{KEIC_HOSTED_DEV_ACK:'NO'},{KEIC_HOSTED_DEV_TOKEN:'short'},{KEIC_DISPOSABLE_DB:'NO'},{KEIC_DISPOSABLE_DB_NAME:'keic_local'},{KEIC_SYNTHETIC_RISK:'true'},{CORS_ORIGIN:'https://other.example'},{DATABASE_URL:env.DATABASE_URL.replace('db.prisma.io','other.example')},{DATABASE_URL:env.DATABASE_URL.replace('sslaccept=strict','sslaccept=accept_invalid_certs')},{DATABASE_URL:env.DATABASE_URL+'&schema=private'},{DATABASE_URL:env.DATABASE_URL+'&sslmode=disable'}])assert.throws(()=>assertDevelopmentRuntime({...env,...patch}));
});
test('hosted binding rejects unknown database marker and non-synthetic inventory',async()=>{
 const marker={actor:'SYSTEM:HOSTED-DEV',action:'hosted.dev.bind',target:'postgres',detail:{binding:hostedBinding(env),synthetic:true}};
 const db={auditEvent:{findUnique:async q=>{assert.equal(q.where.id,markerId);return marker}},$queryRaw:async()=>[{found:false}]};
 await checkHostedBinding(db,env);
 await assert.rejects(()=>checkHostedBinding(db,{...env,KEIC_HOSTED_DEV_TOKEN:'b'.repeat(64)}));
 await assert.rejects(()=>checkHostedBinding({...db,auditEvent:{findUnique:async()=>null}},env));
 await assert.rejects(()=>checkHostedBinding({...db,$queryRaw:async()=>[{found:true}]},env));
});
