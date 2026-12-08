const test=require('node:test');const assert=require('node:assert/strict');
const {topology,partition,summarize,polygonGeometry}=require('../dist/domain/geographic');const {metric}=require('../dist/domain/analytics');
test('hierarchical partition is disjoint, preserves unmapped',()=>{
 const links=[{parentId:'n',childId:'c1'},{parentId:'n',childId:'c2'},{parentId:'c1',childId:'s1'}];
 const members=[{institutionId:'a',jurisdictionId:'s1'},{institutionId:'b',jurisdictionId:'c2'},{institutionId:'c',jurisdictionId:'n'}];
 const p=partition('n',['c1','c2'],links,members);assert.deepEqual(p.groups.get('c1'),['a']);assert.deepEqual(p.unmapped,['c']);assert.equal(p.expectedIds.length,3);
 assert.throws(()=>partition('n',['c1','s1'],links,members));assert.throws(()=>topology([...links,{parentId:'s1',childId:'n'}]));
 assert.throws(()=>partition('n',['c1','c2'],links,[...members,{institutionId:'a',jurisdictionId:'c2'}]));
});
test('geographic weighted metric and register coverage, no source ids',()=>{
 const f=(id,n,d)=>({id,logicalKey:id,institutionId:id,kind:'ATTENDANCE',observedAt:new Date('2026-02-01'),payload:{attendedDays:n,expectedDays:d}});
 const r=summarize(metric('attendance_rate'),[f('a',90,100),f('b',1,2)],['a','b','c'],{});
 assert.equal(r.value,'89.215686');assert.equal(r.coveragePercent,'66.6667');assert.equal(r.status,'PARTIAL');assert.equal(r.factIds,undefined);
});
test('geometry structural validation does not manufacture polygons',()=>{
 const p={type:'Polygon',coordinates:[[[36,0],[37,0],[37,1],[36,0]]]};
 assert.deepEqual(polygonGeometry(p),p);assert.equal(polygonGeometry(null),null);assert.equal(polygonGeometry({type:'Polygon',coordinates:[[[36,0],[37,0],[37,1],[36,1]]]}),null);assert.equal(polygonGeometry({type:'Polygon',coordinates:[[[190,0],[37,0],[37,1],[190,0]]]}),null);
});

test('legend is descriptive, deduplicates breaks, and keeps null distinct from zero',()=>{const {mapLegend}=require('../dist/domain/geographic');const r=mapLegend([{statistics:{value:'0',status:'AVAILABLE'}},{statistics:{value:'10',status:'PARTIAL'}},{statistics:{value:null,status:'UNAVAILABLE'}}],'learners');assert.deepEqual(r.breaks,['0.000000','10.000000']);assert.equal(r.missingCount,1);assert.equal(r.partialCount,1);assert.equal(r.classification,'NOT_APPROVED_RISK_THRESHOLDS');});
