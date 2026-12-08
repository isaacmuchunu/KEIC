const test=require('node:test');const assert=require('node:assert/strict');const {readFeatures,proposeCountyMapping,verifyMapping}=require('../dist/domain/boundary-import');
const geometry={type:'Polygon',coordinates:[[[36,0],[37,0],[37,1],[36,0]]]};
const fixtures=Array.from({length:47},(_,i)=>({type:'Feature',properties:{shapeID:'shape-'+i,shapeName:'County '+i},geometry}));
const registry=fixtures.map((f,i)=>({id:'id-'+i,code:'DEMO-COUNTY-'+i,name:f.properties.shapeName,tier:'COUNTY'}));
test('47 county bijection and explicit mapping, no missing or duplicate shapes',()=>{
 const features=readFeatures({type:'FeatureCollection',features:fixtures});const mappings=proposeCountyMapping(features,registry);
 assert.equal(verifyMapping(features,registry,mappings,'COUNTY').length,47);
 assert.throws(()=>proposeCountyMapping(features.slice(1),registry));
 assert.throws(()=>verifyMapping(features,registry,[...mappings.slice(1),mappings[1]],'COUNTY'));
 assert.throws(()=>readFeatures({type:'FeatureCollection',features:[fixtures[0],fixtures[0]]}));
});
test('education subcounty mappings are explicit and never inferred',()=>{const f=readFeatures({type:'FeatureCollection',features:[fixtures[0]]});const sub={id:'s',code:'DEMO-SUB',name:'Sub',tier:'SUBCOUNTY'};assert.equal(verifyMapping(f,[sub],[{jurisdictionCode:sub.code,externalCode:f[0].externalCode}],'SUBCOUNTY').length,1);assert.throws(()=>verifyMapping(f,[sub],[{jurisdictionCode:'DEMO-UNKNOWN',externalCode:f[0].externalCode}],'SUBCOUNTY'));});
