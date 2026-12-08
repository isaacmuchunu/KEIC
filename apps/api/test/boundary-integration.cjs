const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {spawnSync}=require('node:child_process');const {PrismaClient}=require('@prisma/client');
const db=new PrismaClient();
test('E09 reviewed 47-feature fixture import, atomic duplicate rejection, explicit subcounty mapping',async()=>{
 assert.equal(process.env.KEIC_DISPOSABLE_DB,'YES');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'keic-geo-test-'));
 try{
 const counties=await db.jurisdiction.findMany({where:{tier:'COUNTY',code:{startsWith:'DEMO-'}},orderBy:{code:'asc'}});
 assert.equal(counties.length,47);
 // Test-only shapes; intentionally NOT Kenya geography.
 const features=counties.map((c,i)=>({type:'Feature',properties:{shapeID:'fixture-'+i,shapeName:c.name},geometry:{type:'Polygon',coordinates:[[[36+i/1000,0],[36.001+i/1000,0],[36.001+i/1000,.001],[36+i/1000,0]]]}}));
 const data=path.join(dir,'test.geojson'),manifest=path.join(dir,'manifest.json');
 fs.writeFileSync(data,JSON.stringify({type:'FeatureCollection',features}));
 const run=(...args)=>spawnSync(process.execPath,['scripts/import-boundaries.cjs',...args],{encoding:'utf8',env:process.env,timeout:130000});
 const p=run('plan',data);assert.equal(p.status,0,p.stderr);const m=JSON.parse(p.stdout);
 Object.assign(m,{source:'SYNTHETIC TEST FIXTURE',release:'fixture-e09',sourceRef:'fixture only',license:'test only',reviewedBy:'ci-fixture',validFrom:'2025-01-01T00:00:00Z',validUntil:'2026-01-01T00:00:00Z',version:2});
 fs.writeFileSync(manifest,JSON.stringify(m));
 const applied=run('apply',data,manifest);assert.equal(applied.status,0,applied.stderr);assert.equal(JSON.parse(applied.stdout).imported,47);
 assert.equal(await db.administrativeBoundary.count({where:{source:'SYNTHETIC TEST FIXTURE'}}),47);
 assert.equal(await db.jurisdictionCrosswalk.count({where:{boundary:{source:'SYNTHETIC TEST FIXTURE'},status:'PROVISIONAL'}}),47);
 const retry=run('apply',data,manifest);assert.notEqual(retry.status,0);assert.equal(await db.administrativeBoundary.count({where:{source:'SYNTHETIC TEST FIXTURE'}}),47);
 }finally{fs.rmSync(dir,{recursive:true,force:true});await db.$disconnect();}
});
