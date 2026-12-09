// Only use an empty, explicitly named, local disposable development database.
require('dotenv').config();
const {spawnSync}=require('node:child_process');
const {PrismaClient}=require('@prisma/client');
const {migrationCandidate,writeCandidate}=require('./migration-candidate.cjs');
(async()=>{
 if(process.env.KEIC_DB_PROFILE==='PRISMA_HOSTED_DEV'){await require('./verify-hosted-dev.cjs').verifyHosted();return;}
 if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES')throw Error('Explicit disposable database opt-in required');
 const expected=process.env.KEIC_DISPOSABLE_DB_NAME;
 const url=new URL(process.env.DATABASE_URL??'');
 if(!expected||!/^keic_[a-z0-9_]+$/.test(expected)||!['localhost','127.0.0.1','[::1]','db'].includes(url.hostname)||decodeURIComponent(url.pathname.slice(1))!==expected||url.searchParams.get('schema')&&url.searchParams.get('schema')!=='public')throw Error('Local named disposable database required');
 const db=new PrismaClient();
 try{
 const [actual]=await db.$queryRaw`SELECT current_database() AS name,current_schema() AS schema`;
 if(actual.name!==expected||actual.schema!=='public')throw Error('Database identity mismatch');
 const rows=await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname=current_schema()`;
 if(rows.length)throw Error('Database schema must be empty');
 }finally{await db.$disconnect();}
 const candidate=migrationCandidate();writeCandidate(candidate);
 const r=spawnSync(process.execPath,[require.resolve('prisma/build/index.js'),'migrate','deploy'],{encoding:'utf8',env:process.env});
 if(r.status!==0)throw Error('Prisma migration deploy failed');
 console.log(JSON.stringify({status:'deployed',migration:candidate.id,sha256:candidate.sha256,synthetic:true}));
})().catch(e=>{console.error(e instanceof TypeError?'Invalid disposable database configuration':e.message);process.exitCode=1;});
