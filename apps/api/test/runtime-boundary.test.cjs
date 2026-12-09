const {test}=require('node:test'),assert=require('node:assert/strict');
const {assertSyntheticRuntime,assertDatabaseIdentity}=require('../dist/domain/runtime-boundary');
const env={NODE_ENV:'development',KEIC_RELEASE_MODE:'SYNTHETIC',KEIC_DISPOSABLE_DB:'YES',KEIC_DISPOSABLE_DB_NAME:'keic_ci',DATABASE_URL:'postgresql://keic:secret@localhost:5432/keic_ci'};
test('local named synthetic DB and explicit identity status, never enables production',()=>{
 assert.deepEqual(assertSyntheticRuntime(env),{mode:'SYNTHETIC',databaseName:'keic_ci',identityConfigured:false,parserConfigured:false,productionEnabled:false});
 for(const v of ['db','127.0.0.1','[::1]'])assert.equal(assertSyntheticRuntime({...env,DATABASE_URL:'postgresql://user:pass@'+v+':5432/keic_ci?schema=public'}).databaseName,'keic_ci');
 assert.doesNotThrow(()=>assertDatabaseIdentity('keic_ci',{name:'keic_ci',schema:'public'}));
 assert.throws(()=>assertDatabaseIdentity('keic_ci',{name:'keic_live',schema:'public'}));
});
test('production, wrong database, hosted host and URL redirection are refused before connecting',()=>{
 for(const patch of [{NODE_ENV:'production'},{KEIC_RELEASE_MODE:'PRODUCTION'},{KEIC_RELEASE_MODE:'UNKNOWN'},{KEIC_DISPOSABLE_DB:'NO'},{DATABASE_URL:'postgresql://user:password@host.example/keic_ci'},{DATABASE_URL:'postgresql://user:password@localhost/live'},{DATABASE_URL:'postgresql://user:password@localhost/keic_ci?schema=private'},{DATABASE_URL:'postgresql://user:password@localhost/keic_ci?host=remote'},{DATABASE_URL:'postgresql://user:password@localhost/keic_ci?schema=public&schema=private'},{KEIC_SYNTHETIC_IMPORTS:'yes'}])assert.throws(()=>assertSyntheticRuntime({...env,...patch}),e=>!e.message.includes('password'));
});
test('configured identity requires HTTPS and MFA; parser must be private and token-authenticated',()=>{
 const identity={OIDC_ISSUER:'https://id.example/realm',OIDC_AUDIENCE:'keic',OIDC_JWKS_URL:'https://id.example/keys',OIDC_REQUIRE_MFA:'true'};
 assert.equal(assertSyntheticRuntime({...env,...identity}).identityConfigured,true);
 assert.throws(()=>assertSyntheticRuntime({...env,...identity,OIDC_REQUIRE_MFA:'false'}));
 assert.throws(()=>assertSyntheticRuntime({...env,...identity,OIDC_JWKS_URL:'http://id.example/keys'}));
 assert.throws(()=>assertSyntheticRuntime({...env,OIDC_ISSUER:identity.OIDC_ISSUER}));
 assert.equal(assertSyntheticRuntime({...env,KEIC_ANALYTICS_URL:'http://analytics:8000',KEIC_ANALYTICS_TOKEN:'a'.repeat(32)}).parserConfigured,true);
 assert.throws(()=>assertSyntheticRuntime({...env,KEIC_ANALYTICS_URL:'http://analytics:8000'}));
 assert.throws(()=>assertSyntheticRuntime({...env,KEIC_ANALYTICS_URL:'https://public.example',KEIC_ANALYTICS_TOKEN:'a'.repeat(32)}));
});
