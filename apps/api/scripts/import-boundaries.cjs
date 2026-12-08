// Offline, explicit review and disposable DB only. No implicit source downloads.
require('dotenv').config();
const fs=require('node:fs');const {createHash}=require('node:crypto');const {PrismaClient}=require('@prisma/client');
const {readFeatures,proposeCountyMapping,verifyMapping}=require('../dist/domain/boundary-import');
const db=new PrismaClient();
async function main(){
 if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_SYNTHETIC_IMPORTS!=='true')throw Error('DISPOSABLE_ONLY');
 const [mode,file,manifestFile]=process.argv.slice(2);
 if(!['plan','apply'].includes(mode)||!file)throw Error('USAGE: pnpm geo:import plan <geojson> OR apply <geojson> <reviewed-manifest.json>');
 if(fs.statSync(file).size>25_000_000)throw Error('FILE_LIMIT');
 const bytes=fs.readFileSync(file),sha256=createHash('sha256').update(bytes).digest('hex');
 const features=readFeatures(JSON.parse(bytes.toString('utf8')));
 const registry=await db.jurisdiction.findMany({where:{code:{startsWith:'DEMO-'},tier:{in:['COUNTY','SUBCOUNTY']}},select:{id:true,code:true,name:true,tier:true}});
 if(mode==='plan'){
  console.log(JSON.stringify({tier:'COUNTY',sha256,source:'geoBoundaries gbOpen KEN ADM1',release:'KEN-ADM1-32016919/2026-11-02',sourceRef:'https://www.geoboundaries.org/api/current/gbOpen/KEN/ADM1/',license:'Public Domain (verify actual file provenance)',version:1,validFrom:'2026-01-01T00:00:00.000Z',reviewedBy:'REPLACE',mappings:proposeCountyMapping(features,registry.filter(r=>r.tier==='COUNTY'))},null,2));return;
 }
 if(!manifestFile||fs.statSync(manifestFile).size>500000)throw Error('MANIFEST_REQUIRED');
 const m=JSON.parse(fs.readFileSync(manifestFile,'utf8'));
 const text=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n;
 if(!['COUNTY','SUBCOUNTY'].includes(m.tier)||m.sha256!==sha256||!text(m.source,200)||!text(m.release,200)||!text(m.sourceRef,1000)||!text(m.license,300)||!text(m.reviewedBy,150)||m.reviewedBy==='REPLACE'||!Number.isSafeInteger(m.version)||m.version<1||m.version>2147483647)throw Error('UNREVIEWED_MANIFEST');
 const from=new Date(m.validFrom),until=m.validUntil?new Date(m.validUntil):null;
 if(!Number.isFinite(+from)||until&&(!Number.isFinite(+until)||until<=from))throw Error('INVALID_INTERVAL');
 const count=await db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(831009)`;
  const live=await tx.jurisdiction.findMany({where:{code:{startsWith:'DEMO-'},tier:{in:['COUNTY','SUBCOUNTY']}},select:{id:true,code:true,name:true,tier:true}});
  const pairs=verifyMapping(features,live,m.mappings,m.tier);
  for(const {feature:f,jurisdiction:j} of pairs){
   const overlap={jurisdictionId:j.id, ...(until?{validFrom:{lt:until}}:{}),OR:[{validUntil:null},{validUntil:{gt:from}}]};
   if(await tx.jurisdictionGeometryVersion.findFirst({where:overlap}))throw Error('OVERLAPPING_GEOMETRY_VERSION');
   if(await tx.jurisdictionCrosswalk.findFirst({where:overlap}))throw Error('OVERLAPPING_CROSSWALK');
   const boundary=await tx.administrativeBoundary.upsert({where:{source_externalCode_version:{source:m.source,externalCode:f.externalCode,version:m.release}},create:{source:m.source,externalCode:f.externalCode,version:m.release,geojson:f.geometry,checksum:f.checksum},update:{}});
   if(boundary.checksum!==f.checksum)throw Error('SOURCE_VERSION_CONFLICT');
   await tx.jurisdictionCrosswalk.create({data:{jurisdictionId:j.id,boundaryId:boundary.id,method:'EXPLICIT_REVIEWED_CARTOGRAPHIC_PROXY',status:'PROVISIONAL',validFrom:from,validUntil:until}});
   await tx.jurisdictionGeometryVersion.create({data:{jurisdictionId:j.id,version:m.version,geojson:f.geometry,checksum:f.checksum,sourceRef:m.sourceRef+' | '+m.release,status:'PROVISIONAL',proxy:true,validFrom:from,validUntil:until}});
  }
  await tx.auditEvent.create({data:{actor:'SYSTEM:DEMO-GEO-IMPORT',action:'geography.proxy.imported',target:m.release,detail:{sha256,source:m.source,sourceRef:m.sourceRef,license:m.license,reviewedBy:m.reviewedBy,tier:m.tier,count:pairs.length}}});
  return pairs.length;
 },{isolationLevel:'Serializable',timeout:120000});
 console.log(JSON.stringify({imported:count,sha256,status:'PROVISIONAL_PROXY',syntheticRegistry:true}));
}
main().catch(()=>{console.error('Boundary import failed; check reviewed mapping, input, overlap and disposable database.');process.exitCode=1;}).finally(()=>db.$disconnect());
