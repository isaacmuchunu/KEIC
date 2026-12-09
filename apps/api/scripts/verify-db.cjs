// Only use an empty, disposable development database. No secrets in output.
require('dotenv').config();
const {spawnSync}=require('node:child_process');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const path=require('node:path');
const {PrismaClient}=require('@prisma/client');
(async()=>{
 if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES')throw Error('Explicit disposable database opt-in required');
 const db=new PrismaClient();
 try {
 const rows=await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname=current_schema()`;
 if(rows.length)throw Error('Database schema must be empty');
 } finally {await db.$disconnect();}
 const cli=require.resolve('prisma/build/index.js');
 const run=(args)=>{const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8',env:process.env});if(r.status!==0)throw Error('Prisma command failed: '+args.slice(0,2).join(' '));return r.stdout;};
 const sql=run(['migrate','diff','--from-empty','--to-schema-datamodel','prisma/schema.prisma','--script']);
 const dir=path.join('prisma','migrations','20261208000000_initial');
 mkdirSync(dir,{recursive:true});
 const all=sql+'\n'+['foundation','intelligence','decision-support','runtime-security','publication','qa','reporting','scenario','model-governance','intake'].map(n=>readFileSync('prisma/constraints/'+n+'.sql','utf8')).join('\n');
 writeFileSync(path.join(dir,'migration.sql'),all,{flag:'wx'});
 writeFileSync('prisma/migrations/migration_lock.toml','provider = "postgresql"\n');
 run(['migrate','deploy']);
 console.log('Initial migration generated and deployed to disposable database.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
