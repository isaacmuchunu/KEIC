import {createHash} from 'node:crypto';
import {polygonGeometry} from './geographic';
import {canonical} from './import-validation';
type Registry={id:string;code:string;name:string;tier:string};
type Mapping={jurisdictionCode:string;externalCode:string};
type Feature={externalCode:string;name:string;geometry:NonNullable<ReturnType<typeof polygonGeometry>>;checksum:string};
const normalize=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'').replace(/county$/,'');
export function readFeatures(input:unknown):Feature[]{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('INVALID_COLLECTION');
 const c=input as {type?:unknown;features?:unknown};
 if(c.type!=='FeatureCollection'||!Array.isArray(c.features)||!c.features.length||c.features.length>500)throw Error('INVALID_COLLECTION');
 const codes=new Set<string>();let coordinates=0;
 return c.features.map(f=>{
  if(!f||typeof f!=='object'||f.type!=='Feature'||!f.properties)throw Error('INVALID_FEATURE');
  const {shapeID,shapeName}=f.properties;
  if(typeof shapeID!=='string'||!shapeID.trim()||shapeID.length>150||codes.has(shapeID)||typeof shapeName!=='string'||!shapeName.trim()||shapeName.length>150)throw Error('INVALID_FEATURE_ID');
  codes.add(shapeID);
  const geometry=polygonGeometry(f.geometry);if(!geometry)throw Error('INVALID_POLYGON');
  coordinates+=JSON.stringify(geometry.coordinates).length;if(coordinates>20_000_000)throw Error('GEOMETRY_BUDGET');
  return {externalCode:shapeID,name:shapeName,geometry,checksum:createHash('sha256').update(canonical(geometry)).digest('hex')};
 });
}
export function proposeCountyMapping(features:readonly Feature[],registry:readonly Registry[]):Mapping[]{
 if(features.length!==47||registry.length!==47||registry.some(r=>r.tier!=='COUNTY'))throw Error('COUNTY_COUNT');
 const aliases:Record<string,string>={nairobicity:'nairobi'};
 const seen=new Set<string>();
 return features.map(f=>{
  const name=normalize(f.name),key=aliases[name]??name;
  const matches=registry.filter(r=>normalize(r.name)===key);
  if(matches.length!==1||seen.has(matches[0].code))throw Error('UNMATCHED_OR_DUPLICATE_COUNTY:'+f.name);
  seen.add(matches[0].code);return {jurisdictionCode:matches[0].code,externalCode:f.externalCode};
 }).sort((a,b)=>a.jurisdictionCode.localeCompare(b.jurisdictionCode));
}
export function verifyMapping(features:readonly Feature[],registry:readonly Registry[],mappings:readonly Mapping[],tier:'COUNTY'|'SUBCOUNTY'){
 if(!Array.isArray(mappings)||!mappings.length||mappings.length>500||tier==='COUNTY'&&(mappings.length!==47||features.length!==47||registry.filter(r=>r.tier==='COUNTY').length!==47))throw Error('MAPPING_COUNT');
 const codes=new Set<string>(),ids=new Set<string>(),byCode=new Map(features.map(f=>[f.externalCode,f]));
 return mappings.map(m=>{
  if(!m||typeof m.externalCode!=='string'||typeof m.jurisdictionCode!=='string')throw Error('INVALID_MAPPING');
  const f=byCode.get(m.externalCode),j=registry.find(r=>r.code===m.jurisdictionCode);
  if(!f||!j||j.tier!==tier||!j.code.startsWith('DEMO-')||codes.has(m.externalCode)||ids.has(j.id))throw Error('INVALID_OR_DUPLICATE_MAPPING');
  codes.add(m.externalCode);ids.add(j.id);return {feature:f,jurisdiction:j};
 });
}
