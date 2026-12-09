// Offline release review only. Trust store and signatures must be provisioned independently.
const {createHash,createPublicKey,verify}=require('node:crypto');
const {readFileSync,lstatSync,realpathSync}=require('node:fs');
const path=require('node:path');
const gates=['A_DEPLOYMENT','B_DATABASE_RECOVERY','C_IDENTITY','D_DATA_PROTECTION','E_INTEGRATION','F_OPERATIONS','G_VALIDATION','H_ACCEPTANCE'];
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
const digest=v=>createHash('sha256').update(v).digest('hex');
const unsigned=e=>({gate:e.gate,releaseDigest:e.releaseDigest,artifactDigest:e.artifactDigest,author:e.author,reviewer:e.reviewer,approved:e.approved,expiresAt:e.expiresAt});
function review(releaseDigest,evidence,trust,artifactRoot,now=new Date()){
 if(!hex(releaseDigest)||!Number.isFinite(+now)||!Array.isArray(evidence)||evidence.length>32||!Array.isArray(trust)||trust.length>64||trust.some(t=>!t||typeof t.id!=='string'||!t.id.trim()||!Array.isArray(t.gates)||typeof t.publicKey!=='string')||new Set(trust.map(t=>t.id)).size!==trust.length)throw Error('Invalid review configuration');
 const root=realpathSync(artifactRoot);
 if(!lstatSync(root).isDirectory())throw Error('Invalid evidence directory');
 const unexpected=evidence.some(e=>!e||!gates.includes(e.gate));
 const results=gates.map(gate=>{
  const rows=evidence.filter(e=>e?.gate===gate);let reason='MISSING_OR_DUPLICATE';
  if(rows.length===1){const e=rows[0];reason='INVALID_EVIDENCE';
   if(e.releaseDigest===releaseDigest&&hex(e.artifactDigest)&&typeof e.author==='string'&&!!e.author.trim()&&typeof e.reviewer==='string'&&!!e.reviewer.trim()&&e.author.trim()!==e.reviewer.trim()&&e.approved===true&&Number.isFinite(Date.parse(e.expiresAt))&&Date.parse(e.expiresAt)>+now&&typeof e.signature==='string'&&/^[A-Za-z0-9+/]{86}==$/.test(e.signature)){
    reason='UNTRUSTED_REVIEWER';const key=trust.find(t=>t.id===e.reviewer&&t.gates.includes(gate));
    if(key){reason='SIGNATURE_OR_ARTIFACT_INVALID';try{
     const publicKey=createPublicKey(key.publicKey),file=path.join(root,e.artifactDigest);
     const stat=lstatSync(file);
     if(publicKey.asymmetricKeyType==='ed25519'&&stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=16*1024*1024&&realpathSync(file)===file&&digest(readFileSync(file))===e.artifactDigest&&verify(null,Buffer.from(canonical(unsigned(e))),publicKey,Buffer.from(e.signature,'base64')))reason='VERIFIED';
    }catch{}}
   }
  }
  return {gate,accepted:reason==='VERIFIED',reason};
 });
 return {releaseDigest,results,eligibleForIndependentReview:!unexpected&&results.every(r=>r.accepted),productionEnabled:false,decision:'NO_AUTOMATIC_ACTIVATION'};
}
module.exports={review,canonical,unsigned,digest,gates};
if(require.main===module){try{const [release,evidence,trust,root]=process.argv.slice(2);if(!release||!evidence||!trust||!root)throw Error();const read=p=>{if(lstatSync(p).size>1024*1024)throw Error();return JSON.parse(readFileSync(p,'utf8'))};const r=review(release,read(evidence),read(trust),root);console.log(JSON.stringify(r,null,2));if(!r.eligibleForIndependentReview)process.exitCode=2;}catch{console.error('Release review configuration invalid');process.exitCode=1;}}
