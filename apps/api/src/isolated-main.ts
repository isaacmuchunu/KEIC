import 'reflect-metadata';
import 'dotenv/config';
import {NestFactory} from '@nestjs/core';
import type {NestExpressApplication} from '@nestjs/platform-express';
import {PrismaClient} from '@prisma/client';
import {createRemoteJWKSet} from 'jose';
import {assertSyntheticRuntime,assertDatabaseIdentity} from './domain/runtime-boundary';
import {runPooledCommand} from './domain/pooled-command';
import {IsolatedModule,makePoolVerifier} from './isolated-app';
async function main(){
 const runtime=assertSyntheticRuntime(process.env),secret=process.env.KEIC_POOL_SIGNING_KEY;
 const issuer=process.env.OIDC_ISSUER,audience=process.env.OIDC_AUDIENCE,jwks=process.env.OIDC_JWKS_URL;
 if(!issuer||!audience||!jwks||!/^[a-f0-9]{64}$/.test(secret??'')||process.env.OIDC_REQUIRE_MFA!=='true')throw Error('Isolated authentication not configured');
 const db=new PrismaClient();
 try{
  await db.$connect();
  const [role]=await db.$queryRaw<{name:string;schema:string;login:string;session:string;privileged:boolean;members:boolean;directAccess:boolean;privateAccess:boolean;ddl:boolean}[]>`
  SELECT current_database() AS name,current_schema() AS schema,current_user::text AS login,session_user::text AS session,
   rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication AS privileged,
   EXISTS(SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) AS members,
   EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','keic_private') AND c.relkind IN ('r','p','v','m') AND (has_table_privilege(c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES') OR has_any_column_privilege(c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) AS "directAccess",
   has_schema_privilege('keic_private','USAGE') OR has_schema_privilege('keic_crypto','USAGE') AS "privateAccess",
   has_schema_privilege('public','CREATE') OR has_schema_privilege('keic_reporting','CREATE') AS ddl FROM pg_roles WHERE rolname=current_user`;
  assertDatabaseIdentity(runtime.databaseName,role);
  if(role.login!=='keic_pool_gateway'||role.session!==role.login||role.privileged||role.members||role.directAccess||role.privateAccess||role.ddl)throw Error('Unsafe pool database identity');
  const verify=makePoolVerifier(issuer,audience,createRemoteJWKSet(new URL(jwks),{timeoutDuration:5000}));
  const key=Buffer.from(secret!,'hex');
  const app=await NestFactory.create<NestExpressApplication>(IsolatedModule.configure({verify,execute:(identity,op,args)=>runPooledCommand(db,key,identity,op,args)}),{logger:false});
  app.useBodyParser('json',{limit:'16kb'});app.setGlobalPrefix('api/v1');
  const close=async()=>{await app.close();await db.$disconnect();key.fill(0);};
  process.once('SIGTERM',()=>void close());process.once('SIGINT',()=>void close());
  await app.listen(Number(process.env.PORT||3001),'127.0.0.1');
 }catch(e){await db.$disconnect();throw e;}
}
void main().catch(()=>{console.error('Isolated API startup refused or failed');process.exitCode=1});
