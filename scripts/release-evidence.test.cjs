const {test}=require('node:test'),assert=require('node:assert/strict'),{generateKeyPairSync,sign}=require('node:crypto'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {review,canonical,unsigned,digest,gates}=require('./release-evidence.cjs');
test('offline evidence verifies independent reviewer signatures, exact release, expiry and artifact bytes, never activates production',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'keic-release-'));
 try{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519'),trust=[{id:'reviewer',gates:[...gates],publicKey:publicKey.export({type:'spki',format:'pem'})}],release='a'.repeat(64),bytes=Buffer.from('synthetic test evidence'),hash=digest(bytes),now=new Date('2026-12-09T00:00:00Z');
 fs.writeFileSync(path.join(root,hash),bytes);
 const signed=e=>({...e,signature:sign(null,Buffer.from(canonical(unsigned(e))),privateKey).toString('base64')});
 const evidence=gates.map(gate=>signed({gate,releaseDigest:release,artifactDigest:hash,author:'author',reviewer:'reviewer',approved:true,expiresAt:'2027-01-01T00:00:00Z'}));
 const r=review(release,evidence,trust,root,now);assert.equal(r.eligibleForIndependentReview,true);assert.equal(r.productionEnabled,false);
 for(const rows of [evidence.slice(1),[...evidence,evidence[0]],[...evidence,{...evidence[0],gate:'UNKNOWN'}],[{...evidence[0],approved:false},...evidence.slice(1)],[signed({...evidence[0],author:'reviewer'}),...evidence.slice(1)],[signed({...evidence[0],expiresAt:'2020-01-01T00:00:00Z'}),...evidence.slice(1)]])assert.equal(review(release,rows,trust,root,now).eligibleForIndependentReview,false);
 assert.equal(review('b'.repeat(64),evidence,trust,root,now).eligibleForIndependentReview,false);
 assert.equal(review(release,evidence,[{...trust[0],gates:[]}],root,now).eligibleForIndependentReview,false);
 fs.writeFileSync(path.join(root,hash),'modified');assert.equal(review(release,evidence,trust,root,now).eligibleForIndependentReview,false);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
