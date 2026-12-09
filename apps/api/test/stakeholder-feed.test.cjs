const {test}=require('node:test');
const assert=require('node:assert/strict');
const {consumeFeed,feedPageKey}=require('../dist/domain/stakeholder-feed');
const policy={sourceId:'synthetic',contractVersion:1,maxPages:4,maxRows:10,timeoutMs:1000};
const initial={cursor:null,page:0,rows:0,complete:false};
test('feed checkpoints resume with stable keys and bounded pages',async()=>{
 const transport={read:async c=>c===null?{rows:[1,2],nextCursor:'b'}:{rows:[3],nextCursor:null}};
 const commits=[];const done=await consumeFeed(policy,transport,initial,async(rows,next,key)=>commits.push({rows,next,key}));
 assert.deepEqual(done,{cursor:null,page:2,rows:3,complete:true});
 assert.equal(commits[0].key,feedPageKey(policy,null));
 await consumeFeed(policy,transport,commits[0].next,async(rows,next,key)=>assert.equal(key,commits[1].key));
 await assert.rejects(()=>consumeFeed(policy,{read:async()=>({rows:[1],nextCursor:'b'})},initial,async()=>{}));
 await assert.rejects(()=>consumeFeed({...policy,maxRows:1},transport,initial,async()=>{}));
 await assert.rejects(()=>consumeFeed(policy,transport,initial,async()=>{throw Error('transaction failed')}));
});
