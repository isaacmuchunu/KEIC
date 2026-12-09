const {test}=require('node:test');
const assert=require('node:assert/strict');
const {stageChunks}=require('../dist/domain/chunk-staging');
const hash='a'.repeat(64),start={nextRow:0,nextChunk:0,complete:false};
async function* rows(n){for(let i=0;i<n;i++)yield i;}
test('large normalized stream stages bounded chunks and resumes',async()=>{
 const commits=[];const end=await stageChunks(rows(1201),hash,start,async(r,k,c)=>commits.push({r,k,c}));
 assert.deepEqual(commits.map(x=>x.r.length),[500,500,201]);
 assert.deepEqual(end,{nextRow:1201,nextChunk:3,complete:true});
 const resumed=[];await stageChunks(rows(1201),hash,commits[0].c,async(r,k,c)=>resumed.push({r,k,c}));
 assert.deepEqual(resumed,commits.slice(1));
 await assert.rejects(()=>stageChunks(rows(499),hash,commits[0].c,async()=>{}));
 await assert.rejects(()=>stageChunks(rows(3),hash,start,async()=>{},2));
 const exact=[];await stageChunks(rows(500),hash,start,async(r,k,c)=>exact.push({r,k,c}));
 assert.equal(exact[1].r.length,0);assert.equal(exact[1].c.complete,true);
});
