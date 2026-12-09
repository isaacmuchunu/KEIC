// Reproduce the reviewed synthetic baseline byte-for-byte; never change its manifest to bypass a mismatch.
const {spawnSync}=require('node:child_process');
const {readFileSync:readBytes,writeFileSync,mkdirSync,existsSync}=require('node:fs');
const readFileSync=(file,encoding)=>{const b=Buffer.from(readBytes(file).toString('utf8').replace(/\r\n/g,'\n'),'utf8');return encoding?b.toString(encoding):b;};
const {createHash}=require('node:crypto');
const path=require('node:path');
const base=path.join('prisma','baseline','20261208000000_initial');
const manifest=JSON.parse(readFileSync(path.join(base,'manifest.json'),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
function migrationCandidate(){
 if(require('prisma/package.json').version!==manifest.prismaVersion)throw Error('Prisma baseline version mismatch');
 const schema=path.join(base,'schema.prisma');
 // Until a subsequent reviewed migration is introduced, reject untracked schema/constraint drift.
 for(const p of manifest.constraintOrder.map(n=>'constraints/'+n+'.sql')){
  if(!readFileSync(path.join(base,p)).equals(readFileSync(path.join('prisma',p))))throw Error('Untracked schema change; append a reviewed migration: '+p);
 }
 const r=spawnSync(process.execPath,[require.resolve('prisma/build/index.js'),'migrate','diff','--from-empty','--to-schema-datamodel',schema,'--script'],{encoding:'utf8',env:process.env});
 if(r.status!==0)throw Error('Baseline generation failed');
 const sql=r.stdout.replace(/\r\n/g,'\n')+'\n'+manifest.constraintOrder.map(n=>readFileSync(path.join(base,'constraints',n+'.sql'),'utf8')).join('\n');
 if(hash(sql)!==manifest.candidateSha256)throw Error('Baseline migration digest mismatch');
 const extension=path.join('prisma','baseline','20261209000000_pathways');
 const e17=readFileSync(schema,'utf8').replace('  connectivity ConnectivityFact?','  connectivity ConnectivityFact?\n  pathway PathwayFact?').replace(/(model SeniorPathwayReference \{[\s\S]*?)(  @@unique)/,'$1  combinations SeniorCombinationReference[]\n$2')+readFileSync(path.join(extension,'schema-addition.prisma'),'utf8');
 const inclusion=path.join('prisma','baseline','20261209010000_inclusion');
 const e18=e17.replace('  pathway PathwayFact?',"  pathway PathwayFact?\n  inclusion InclusionFact?\n  inclusionAccess InclusionAccessFact?\n  inclusionDevice InclusionDeviceFact?\n  inclusionStaff InclusionStaffFact?")+readFileSync(path.join(inclusion,'schema-addition.prisma'),'utf8');
 const graph=path.join('prisma','baseline','20261209020000_competency_graph');
 const e20=e18.replace('  pathways SeniorPathwayReference[]','  pathways SeniorPathwayReference[]\n  competencyGraphs CompetencyGraphReference[]')+readFileSync(path.join(graph,'schema-addition.prisma'),'utf8');
 const registry=path.join('prisma','baseline','20261209030000_model_registry');
 const e23=e20.replace(' monitoring ModelMonitoringCheck[]',' monitoring ModelMonitoringCheck[]\n governedVersion GovernedModelVersion?')+readFileSync(path.join(registry,'schema-addition.prisma'),'utf8');
 const indexes=path.join('prisma','baseline','20261209040000_assurance_indexes');
 const expected=e23.replace('  @@index([sourceId, artifactHash])','  @@index([sourceId, artifactHash])\n  @@index([submittedBy, domain, purpose, createdAt])').replace('  @@id([publicationId, logicalKey])','  @@id([publicationId, logicalKey])\n  @@index([factId, logicalKey])');
 if(expected!==readFileSync(path.join('prisma','schema.prisma'),'utf8'))throw Error('Untracked schema drift after assurance indexes');
 const nextSql=readFileSync(path.join(extension,'migration.sql'),'utf8');
 return {id:manifest.id,sql,sha256:manifest.candidateSha256,subsequent:[{id:'20261209000000_pathways',sql:nextSql,sha256:hash(nextSql)},{id:'20261209010000_inclusion',sql:readFileSync(path.join(inclusion,'migration.sql'),'utf8'),sha256:hash(readFileSync(path.join(inclusion,'migration.sql')))},{id:'20261209020000_competency_graph',sql:readFileSync(path.join(graph,'migration.sql'),'utf8'),sha256:hash(readFileSync(path.join(graph,'migration.sql')))},{id:'20261209030000_model_registry',sql:readFileSync(path.join(registry,'migration.sql'),'utf8'),sha256:hash(readFileSync(path.join(registry,'migration.sql')))},{id:'20261209040000_assurance_indexes',sql:readFileSync(path.join(indexes,'migration.sql'),'utf8'),sha256:hash(readFileSync(path.join(indexes,'migration.sql')))}]};
}
function writeCandidate(candidate){
 const root=path.join('prisma','migrations'),dir=path.join(root,candidate.id),target=path.join(dir,'migration.sql'),lock=path.join(root,'migration_lock.toml');
 if(existsSync(root))throw Error('Migration directory already exists; use a clean checkout, never overwrite history');
 mkdirSync(dir,{recursive:true});writeFileSync(target,candidate.sql,{flag:'wx'});writeFileSync(lock,'provider = "postgresql"\n',{flag:'wx'});
 for(const m of candidate.subsequent??[]){const next=path.join(root,m.id);mkdirSync(next);writeFileSync(path.join(next,'migration.sql'),m.sql,{flag:'wx'});}
}
module.exports={migrationCandidate,writeCandidate};
if(require.main===module){try{const c=migrationCandidate();console.log(JSON.stringify({id:c.id,sha256:c.sha256,verified:true}));}catch(e){console.error(e.message);process.exitCode=1;}}
