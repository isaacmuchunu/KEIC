const {test}=require('node:test'),assert=require('node:assert/strict'),{migrationTarget}=require('../lib/database/migration-target.cjs');
const base={KEIC_SCHEMA_DEPLOY_MODE:'DISPOSABLE_REHEARSAL',KEIC_SCHEMA_DATABASE_NAME:'keic_migration_ci',KEIC_SCHEMA_DATABASE_URL:'postgresql://keic_prod_migrator:example@localhost/keic_migration_ci',KEIC_DISPOSABLE_DB:'YES'};
test('schema target requires dedicated role and rejects connection overrides',()=>{
 assert.equal(migrationTarget(base).name,'keic_migration_ci');
 for(const patch of [{KEIC_SCHEMA_DATABASE_URL:'postgresql://keic:pass@localhost/keic_migration_ci'},{KEIC_SCHEMA_DATABASE_URL:base.KEIC_SCHEMA_DATABASE_URL+'?host=other'},{KEIC_SCHEMA_DATABASE_URL:base.KEIC_SCHEMA_DATABASE_URL+'?sslmode=require&sslmode=disable'},{DATABASE_URL:base.KEIC_SCHEMA_DATABASE_URL},{KEIC_DISPOSABLE_DB:'NO'}])assert.throws(()=>migrationTarget({...base,...patch}));
});
test('approved schema-only deployment requires strict TLS and explicit approval, not runtime activation',()=>{
 const env={KEIC_SCHEMA_DEPLOY_MODE:'APPROVED_SCHEMA_ONLY',KEIC_SCHEMA_DATABASE_NAME:'keic_operational',KEIC_SCHEMA_DATABASE_URL:'postgresql://keic_prod_migrator:example@db.example.invalid/keic_operational?sslmode=require&sslaccept=strict',KEIC_SCHEMA_CHANGE_APPROVAL:'YES'};
 assert.equal(migrationTarget(env).mode,'APPROVED_SCHEMA_ONLY');
 for(const patch of [{KEIC_SCHEMA_CHANGE_APPROVAL:'NO'},{KEIC_SCHEMA_DATABASE_URL:env.KEIC_SCHEMA_DATABASE_URL.replace('sslaccept=strict','sslaccept=accept_invalid_certs')},{KEIC_DISPOSABLE_DB:'YES'}])assert.throws(()=>migrationTarget({...env,...patch}));
});
