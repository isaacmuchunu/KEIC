// Bounded local smoke only, never targets an external URL or makes authenticated requests.
const {performance}=require('node:perf_hooks'),assert=require('node:assert/strict');
const base='http://127.0.0.1:8080';
async function sample(path,status){const start=performance.now(),r=await fetch(base+path,{redirect:'error',signal:AbortSignal.timeout(5000)});assert.equal(r.status,status);const text=await r.text();assert.ok(text.length<2e6);if(path==='/'){assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('x-frame-options'),'DENY');assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.match(r.headers.get('content-security-policy')??'',/frame-ancestors 'none'/);assert.match(r.headers.get('content-security-policy')??'',/object-src 'none'/);}
 if(status===401){const denied=JSON.parse(text);assert.equal(denied.statusCode,401);assert.equal(denied.message,'Unauthorized');assert.deepEqual(Object.keys(denied).sort(),['message','statusCode']);}
 if(path.endsWith('/ready')){const d=JSON.parse(text);assert.equal(d.synthetic,true);assert.equal(d.productionEnabled,false);assert.equal(d.status,'ready');assert.equal(r.headers.get('cache-control'),'no-store');}return performance.now()-start;}
(async()=>{
 const ready=[];for(let batch=0;batch<5;batch++)ready.push(...await Promise.all(Array.from({length:4},()=>sample('/api/v1/health/ready',200))));
 const denied=await sample('/api/v1/workspace/contexts',401),web=await sample('/',200);
 ready.sort((a,b)=>a-b);
 console.log(JSON.stringify({scope:'LOCAL_UNAUTHENTICATED_SMOKE_NOT_LOAD_TEST',requests:22,concurrency:4,readinessP95Ms:Math.round(ready[Math.ceil(ready.length*.95)-1]),denialMs:Math.round(denied),webMs:Math.round(web),productionEnabled:false}));
})().catch(()=>{console.error('Synthetic smoke failed');process.exitCode=1});
