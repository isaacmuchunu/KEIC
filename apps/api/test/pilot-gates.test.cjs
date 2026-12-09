const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pilotGates,evaluatePilotGates}=require('../dist/domain/pilot-gates');
test('all eight independent current release gates required; never enables production',()=>{
 const release='a'.repeat(64),now=new Date('2026-12-09T00:00:00Z');
 const evidence=pilotGates.map(gate=>({gate,releaseDigest:release,artifactDigest:'b'.repeat(64),author:'engineer',reviewer:'reviewer',approved:true,expiresAt:'2027-01-01T00:00:00Z'}));
 assert.equal(evaluatePilotGates(release,evidence,now).eligibleForReview,true);
 assert.equal(evaluatePilotGates(release,evidence,now).productionEnabled,false);
 for(const list of [evidence.slice(1),[...evidence,evidence[0]],evidence.map(e=>({...e,reviewer:e.author})),evidence.map(e=>({...e,expiresAt:now.toISOString()})),evidence.map(e=>({...e,releaseDigest:'c'.repeat(64)}))])assert.equal(evaluatePilotGates(release,list,now).eligibleForReview,false);
});
