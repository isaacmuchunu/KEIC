// Synthetic CI restore only; compare exact rows as well as schema controls.
require('dotenv').config();
const {PrismaClient}=require('@prisma/client');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
let stage='configuration';
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const safe=(value,name)=>{const u=new URL(value??'');if(!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.pathname!=='/'+name)throw Error('Explicit local CI database required');return u};
async function snapshot(db){
 stage='table-catalogue';
 const tables=await db.$queryRaw`SELECT schemaname::text AS schemaname,tablename::text AS tablename FROM pg_tables WHERE schemaname IN ('public','keic_private','keic_reporting') ORDER BY schemaname,tablename`;
 const result={};
 for(const {schemaname,tablename} of tables){
  if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(tablename))throw Error('Unexpected table');
  const qualified='"'+schemaname+'"."'+tablename+'"',key=schemaname==='public'?tablename:schemaname+'.'+tablename;
  stage='table-content:'+key;
  const [count]=await db.$queryRawUnsafe('SELECT count(*)::int AS n FROM '+qualified);
  if(count.n>50000)throw Error('Synthetic verification bound exceeded');
  const rows=await db.$queryRawUnsafe('SELECT to_jsonb(t)::text AS row FROM '+qualified+' t ORDER BY to_jsonb(t)::text COLLATE "C"');
  result[key]={count:count.n,digest:digest(rows.map(r=>r.row))};
 }
 stage='schema-controls';
 const rawControls=await db.$queryRaw`SELECT 'constraint' AS kind, c.conname::text AS name, c.conrelid::regclass::text AS target, pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname IN ('public','keic_private','keic_reporting')
 UNION ALL SELECT 'trigger', t.tgname::text, t.tgrelid::regclass::text, pg_get_triggerdef(t.oid) FROM pg_trigger t JOIN pg_class r ON r.oid=t.tgrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname IN ('public','keic_private','keic_reporting') AND NOT t.tgisinternal
 UNION ALL SELECT 'policy', policyname::text, tablename::text, concat_ws('|',cmd,permissive,roles::text,qual,with_check) FROM pg_policies WHERE schemaname IN ('public','keic_private','keic_reporting')
 UNION ALL SELECT 'index', i.indexname::text, i.tablename::text, i.indexdef FROM pg_indexes i WHERE i.schemaname IN ('public','keic_private','keic_reporting')
 UNION ALL SELECT 'rls',relname::text,relname::text,concat_ws('|',relrowsecurity,relforcerowsecurity) FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname IN ('public','keic_private','keic_reporting') AND relkind='r'
 UNION ALL SELECT 'function',p.proname::text,n.nspname::text,concat_ws('|',pg_get_functiondef(p.oid),pg_get_userbyid(p.proowner),p.proacl::text) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='keic_reporting'
 UNION ALL SELECT 'table-owner',r.relname::text,n.nspname::text,concat_ws('|',pg_get_userbyid(r.relowner),(SELECT string_agg(concat_ws(':',a.grantor,a.grantee,a.privilege_type,a.is_grantable),',' ORDER BY a.grantor,a.grantee,a.privilege_type,a.is_grantable) FROM aclexplode(COALESCE(r.relacl,acldefault('r',r.relowner))) a)) FROM pg_class r JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname IN ('public','keic_private','keic_reporting') AND r.relkind='r'
 UNION ALL SELECT 'column-acl',a.attname::text,r.relname::text,(SELECT string_agg(concat_ws(':',x.grantor,x.grantee,x.privilege_type,x.is_grantable),',' ORDER BY x.grantor,x.grantee,x.privilege_type,x.is_grantable) FROM aclexplode(a.attacl) x) FROM pg_attribute a JOIN pg_class r ON r.oid=a.attrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname IN ('public','keic_private','keic_reporting') AND r.relkind='r' AND a.attnum>0 AND NOT a.attisdropped AND a.attacl IS NOT NULL
 UNION ALL SELECT 'schema-owner',n.nspname::text,n.nspname::text,concat_ws('|',pg_get_userbyid(n.nspowner),n.nspacl::text) FROM pg_namespace n WHERE n.nspname IN ('keic_private','keic_reporting')
 ORDER BY 1,2,3,4`;
 // pg_dump reparses the deparsed expression and flattens the initial nested AND.
 // Normalize only the five observed, precisely identified associative range groups.
 const ranges={ModelEvaluationEvent_check:['sequence','1','3'],ModelEvaluation_check:['version','0','3'],ModelMonitoringCheck_check:['"evaluationVersion"','0','3'],ScenarioEvent_check:['sequence','1','2'],ScenarioRun_check:['version','0','2']};
 const controls=rawControls.map(c=>{
  const range=c.kind==='constraint'&&Object.hasOwn(ranges,c.name)?ranges[c.name]:null;
  if(!range)return c;
  const [column,min,max]=range,group='(('+column+' >= '+min+') AND ('+column+' <= '+max+'))';
  const prefix='CHECK (('+group+' AND ';
  return c.definition.startsWith(prefix)?{...c,definition:'CHECK (('+group.slice(1,-1)+' AND '+c.definition.slice(prefix.length)}:c;
 });
 return {tables:result,controls,controlDigest:digest(controls),controlCount:controls.length};
}
(async()=>{
 if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_DISPOSABLE_DB_NAME!=='keic_ci')throw Error('CI synthetic recovery verification only');
 const a=safe(process.env.DATABASE_URL,'keic_ci'),b=safe(process.env.KEIC_RESTORE_DATABASE_URL,'keic_ci_restore');
 if(a.host!==b.host)throw Error('Unexpected restore target');
 const source=new PrismaClient({datasourceUrl:a.href}),restore=new PrismaClient({datasourceUrl:b.href});
 try{
  const sa=await snapshot(source),sb=await snapshot(restore);
  stage='compare-table-catalogue';assert.deepEqual(Object.keys(sb.tables),Object.keys(sa.tables));
  for(const name of Object.keys(sa.tables)){stage='compare-table:'+name;assert.deepEqual(sb.tables[name],sa.tables[name]);}
  stage='compare-schema-controls';
  if(sb.controlDigest!==sa.controlDigest){
   const keyed=rows=>new Map(rows.map(r=>[JSON.stringify([r.kind,r.target,r.name]),r.definition]));
   const left=keyed(sa.controls),right=keyed(sb.controls);
   const differences=[...new Set([...left.keys(),...right.keys()])].filter(k=>left.get(k)!==right.get(k)).map(k=>({control:JSON.parse(k),source:left.get(k)??null,restored:right.get(k)??null}));
   console.error(JSON.stringify({sourceCount:sa.controlCount,restoredCount:sb.controlCount,differences:differences.slice(0,30)}));
  }
  assert.equal(sb.controlCount,sa.controlCount);assert.equal(sb.controlDigest,sa.controlDigest);
  for(const table of ['Institution','RawImportRecord','FactRevision','DataPublication','AuditEvent','ReportDocument'])assert.ok(sa.tables[table]?.count>0,'Missing exercised table '+table);
  stage='immutability';const row=await restore.rawImportRecord.findFirstOrThrow();
  await assert.rejects(()=>restore.rawImportRecord.update({where:{id:row.id},data:{payloadHash:'restore-tamper'}}));
  stage='restored-model-immutability';
  const model=await restore.governedModelVersion.findFirst();
  if(model)await assert.rejects(()=>restore.governedModelVersion.update({where:{id:model.id},data:{cardDigest:'0'.repeat(64)}}));
  const event=await restore.governedModelEvent.findFirst();
  if(event)await assert.rejects(()=>restore.governedModelEvent.update({where:{id:event.id},data:{rationale:'Tampered restored event'}}));
  const check=await restore.governedModelCheck.findFirst();
  if(check)await assert.rejects(()=>restore.governedModelCheck.update({where:{id:check.id},data:{evidenceDigest:'0'.repeat(64)}}));
  stage='restored-rls';const batch=await restore.importBatch.findFirstOrThrow();
  await restore.$transaction(async tx=>{
   await tx.$executeRawUnsafe('SET LOCAL ROLE keic_runtime');
   assert.equal(await tx.importBatch.count(),0);
   await tx.$queryRaw`SELECT set_config('keic.actor_id',${batch.submittedBy},true)`;
   assert.ok(await tx.importBatch.count()>0);
   await tx.$queryRaw`SELECT set_config('keic.actor_id','restore-unrelated-actor',true)`;
   assert.equal(await tx.importBatch.count(),0);
   assert.equal(await tx.rawImportRecord.count(),0);
  });
  console.log(JSON.stringify({synthetic:true,verified:true,tableCount:Object.keys(sa.tables).length,rowCount:Object.values(sa.tables).reduce((n,t)=>n+t.count,0),schemaControlCount:sa.controlCount,manifestSha256:digest({tables:sa.tables,controlDigest:sa.controlDigest,controlCount:sa.controlCount}),scope:'LOGICAL_RESTORE_SINGLE_INSTANCE_ONLY'}));
 }finally{await source.$disconnect();await restore.$disconnect();}
})().catch(e=>{console.error(JSON.stringify({error:'Synthetic restore verification failed',stage,code:typeof e.code==='string'?e.code:'UNKNOWN',sqlstate:typeof e.meta?.code==='string'?e.meta.code:undefined}));process.exitCode=1;});
