import {Prisma} from '@prisma/client';
import {AnalyticalFact,Filters,MetricSpec,calculate} from './analytics';
export type Link={parentId:string;childId:string};
export type Member={institutionId:string;jurisdictionId:string};
export function topology(links:readonly Link[]){
 const parents=new Map<string,string>(),children=new Map<string,string[]>();
 for(const {parentId,childId} of links){
  if(parentId===childId||parents.has(childId))throw Error('AMBIGUOUS_HIERARCHY');
  parents.set(childId,parentId);children.set(parentId,[...(children.get(parentId)??[]),childId]);
 }
 for(const child of parents.keys()){const seen=new Set<string>();let p:string|undefined=child;while(p){if(seen.has(p))throw Error('HIERARCHY_CYCLE');seen.add(p);p=parents.get(p);}}
 const descendants=(root:string)=>{const out=new Set<string>(),stack=[root];while(stack.length){const id=stack.pop()!;if(out.has(id))throw Error('HIERARCHY_CYCLE');out.add(id);stack.push(...(children.get(id)??[]));}return out;};
 return {parents,children,descendants};
}
export function partition(root:string,groupIds:readonly string[],links:readonly Link[],members:readonly Member[]){
 const t=topology(links),within=t.descendants(root),owners=new Map<string,string>(),groups=new Map<string,string[]>(),unmapped:string[]=[];
 for(const id of groupIds){
  if(groups.has(id)||!within.has(id))throw Error('INVALID_GROUP');
  groups.set(id,[]);
  for(const child of t.descendants(id)){if(owners.has(child))throw Error('OVERLAPPING_GROUPS');owners.set(child,id);}
 }
 const seen=new Set<string>();
 for(const m of members){if(!within.has(m.jurisdictionId))continue;if(seen.has(m.institutionId))throw Error('AMBIGUOUS_MEMBERSHIP');seen.add(m.institutionId);
  const group=owners.get(m.jurisdictionId);if(group)groups.get(group)!.push(m.institutionId);else unmapped.push(m.institutionId);
 }
 return {groups,unmapped,expectedIds:[...seen].sort()};
}
export function summarize(m:MetricSpec,facts:readonly AnalyticalFact[],expectedIds:readonly string[],filters:Filters,basis='REGISTERED_INSTITUTIONS_NOT_METRIC_CELL_COMPLETENESS'){
 const {factIds,...rest}=calculate(m,facts,expectedIds,filters,{minimumCoverage:0,minimumCohort:null});
 // Lineage references are not disclosed through geographic aggregates.
 return {...rest,evidenceFactCount:factIds.length,denominatorBasis:basis};
}
type Point=number[];
function ring(v:unknown):boolean{
 if(!Array.isArray(v)||v.length<4||v.length>100000)return false;
 if(!v.every(p=>Array.isArray(p)&&p.length===2&&p.every(x=>typeof x==='number'&&Number.isFinite(x))&&p[0]>=-180&&p[0]<=180&&p[1]>=-90&&p[1]<=90))return false;
 const pts=v as Point[],first=pts[0],last=pts[pts.length-1];
 if(first[0]!==last[0]||first[1]!==last[1])return false;
 let area=0;for(let i=1;i<pts.length;i++)area+=pts[i-1][0]*pts[i][1]-pts[i][0]*pts[i-1][1];
 return Number.isFinite(area)&&Math.abs(area)>1e-12;
}
export function polygonGeometry(input:unknown):{type:'Polygon'|'MultiPolygon';coordinates:unknown}|null{
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const v=input as {type?:unknown;coordinates?:unknown};
 const polygon=(x:unknown)=>Array.isArray(x)&&x.length>0&&x.every(ring);
 if(v.type==='Polygon'&&polygon(v.coordinates))return {type:'Polygon',coordinates:v.coordinates};
 if(v.type==='MultiPolygon'&&Array.isArray(v.coordinates)&&v.coordinates.length>0&&v.coordinates.every(polygon))return {type:'MultiPolygon',coordinates:v.coordinates};
 return null;
}

/** Descriptive quantile breaks, not official risk thresholds. Null is a separate class. */
export function mapLegend(rows:readonly {statistics:{value:string|null;status:string}}[],unit:string){
 const values=rows.filter(r=>r.statistics.value!==null&&['AVAILABLE','PARTIAL'].includes(r.statistics.status)).map(r=>new Prisma.Decimal(r.statistics.value!)).sort((a,b)=>a.cmp(b));
 const breaks:string[]=[];
 if(values.length){for(let i=0;i<=5;i++){const v=values[Math.floor((values.length-1)*i/5)].toFixed(6);if(breaks.at(-1)!==v)breaks.push(v);}}
 return {method:'DESCRIPTIVE_QUANTILE',unit,breaks,observations:values.length,missingCount:rows.length-values.length,partialCount:rows.filter(r=>r.statistics.status==='PARTIAL').length,classification:'NOT_APPROVED_RISK_THRESHOLDS',missingClass:'NO_DATA'};
}
