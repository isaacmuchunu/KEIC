const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtemp,chmod,readFile,writeFile,readdir,rm,symlink,realpath}=require('node:fs/promises');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {retainSyntheticEvidence}=require('../dist/domain/evidence-storage');
test('synthetic evidence: exact bytes, deduplication, tamper and unsafe paths rejected',async()=>{
 const previous={...process.env},dir=await realpath(await mkdtemp(join(tmpdir(),'keic-evidence-')));
 try{
  await chmod(dir,0o700);process.env.NODE_ENV='test';process.env.KEIC_SYNTHETIC_IMPORTS='true';process.env.KEIC_EVIDENCE_MODE='LOCAL_SYNTHETIC';process.env.KEIC_EVIDENCE_DIR=dir;
  const bytes=Buffer.from('synthetic,fixture\r\n'),b64=bytes.toString('base64'),hash=createHash('sha256').update(bytes).digest('hex');
  assert.deepEqual(await Promise.all([retainSyntheticEvidence(b64,hash),retainSyntheticEvidence(b64,hash)]),[true,true]);
  assert.deepEqual(await readdir(dir),[hash]);assert.deepEqual(await readFile(join(dir,hash)),bytes);
  await assert.rejects(()=>retainSyntheticEvidence(b64,'0'.repeat(64)));
  await writeFile(join(dir,hash),Buffer.alloc(bytes.length));await assert.rejects(()=>retainSyntheticEvidence(b64,hash));
  await rm(join(dir,hash));await symlink('/dev/null',join(dir,hash));await assert.rejects(()=>retainSyntheticEvidence(b64,hash));
  process.env.NODE_ENV='production';await assert.rejects(()=>retainSyntheticEvidence(b64,hash));
  process.env.KEIC_EVIDENCE_MODE='DISABLED';assert.equal(await retainSyntheticEvidence(b64,hash),false);
 }finally{for(const k of ['NODE_ENV','KEIC_EVIDENCE_MODE','KEIC_EVIDENCE_DIR','KEIC_SYNTHETIC_IMPORTS']){if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k];}await rm(dir,{recursive:true,force:true});}
});
