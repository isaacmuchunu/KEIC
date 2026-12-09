const {test}=require('node:test');
const assert=require('node:assert/strict');
const {masterChangeDigest,assertMasterApproval}=require('../dist/domain/master-change');
const proposal={schoolId:'demo-school',currentName:'Demo School',proposedName:'Demo Primary and Junior School',currentLevels:['PRIMARY'],proposedLevels:['PRIMARY','JUNIOR'],currentJurisdiction:'demo-subcounty',proposedJurisdiction:'demo-subcounty',observedAt:'2026-02-01T00:00:00Z'};
test('registry changes require independent approval bound to exact proposal and current baseline',()=>{
 const digest=masterChangeDigest(proposal);
 assert.equal(digest,masterChangeDigest({...proposal,proposedLevels:['JUNIOR','PRIMARY']}));
 assert.doesNotThrow(()=>assertMasterApproval(proposal,'author','reviewer',digest,proposal));
 assert.throws(()=>assertMasterApproval(proposal,'author','author',digest,proposal));
 assert.throws(()=>assertMasterApproval({...proposal,proposedName:'Changed'},'author','reviewer',digest,proposal));
 assert.throws(()=>assertMasterApproval(proposal,'author','reviewer',digest,{...proposal,currentLevels:['SENIOR']}));
 assert.throws(()=>masterChangeDigest({...proposal,proposedJurisdiction:'outside'}));
 assert.throws(()=>masterChangeDigest({...proposal,proposedLevels:['TERTIARY']}));
 assert.throws(()=>masterChangeDigest({...proposal,proposedLevels:['PRIMARY','PRIMARY']}));
});
