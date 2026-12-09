import {Prisma} from '@prisma/client';
import {canonical} from './import-validation';
import {createHash} from 'node:crypto';
export const evidenceDigest=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
export type Node={code:string;label:string;prerequisites:string[]};
export type Graph={nodes:Node[]};
export type Cohort={assessmentCode:string;instrumentVersion:string;gradeCode:string;learningAreaCode:string};
export type Cell={id:string;schoolId:string;competencyCode:string;assessed:number;attained:number};
export type Sample={periodId:string;schoolIds:string[];cells:Cell[]};
const code=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(x);
export function validateGraph(input:unknown):Graph{
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==1||!Array.isArray((input as Graph).nodes))throw Error('GRAPH_FORMAT');
 const nodes=(input as Graph).nodes;
 if(!nodes.length||nodes.length>200||nodes.some(n=>!n||Object.keys(n).sort().join(',')!=='code,label,prerequisites'||!code(n.code)||typeof n.label!=='string'||!n.label.trim()||n.label.length>120||!Array.isArray(n.prerequisites)||n.prerequisites.length>20||n.prerequisites.some(p=>!code(p))||new Set(n.prerequisites).size!==n.prerequisites.length))throw Error('GRAPH_NODE');
 const index=new Map(nodes.map(n=>[n.code,n]));
 if(index.size!==nodes.length||nodes.some(n=>n.prerequisites.some(p=>!index.has(p))))throw Error('GRAPH_REFERENCE');
 const visiting=new Set<string>(),done=new Set<string>();
 function visit(k:string){if(visiting.has(k))throw Error('GRAPH_CYCLE');if(done.has(k))return;visiting.add(k);for(const p of index.get(k)!.prerequisites)visit(p);visiting.delete(k);done.add(k);}
 for(const k of index.keys())visit(k);
 return {nodes:nodes.map(n=>({...n,prerequisites:[...n.prerequisites].sort()})).sort((a,b)=>a.code.localeCompare(b.code))};
}
function prepare(s:Sample){
 const ids=new Set(s.schoolIds),facts=new Set<string>(),byCode=new Map<string,Map<string,Cell>>();
 if(ids.size!==s.schoolIds.length||ids.size>5000||s.cells.length>10000)throw Error('SAMPLE_LIMIT');
 for(const c of s.cells){
  if(!ids.has(c.schoolId)||facts.has(c.id)||!code(c.competencyCode)||!Number.isSafeInteger(c.assessed)||!Number.isSafeInteger(c.attained)||c.assessed<0||c.assessed>2147483647||c.attained<0||c.attained>c.assessed)throw Error('CELL_INTEGRITY');
  facts.add(c.id);const index=byCode.get(c.competencyCode)??new Map<string,Cell>();if(index.has(c.schoolId))throw Error('DUPLICATE_CELL');index.set(c.schoolId,c);byCode.set(c.competencyCode,index);
 }
 return byCode;
}
const decimal=(n:number,d:number)=>new Prisma.Decimal(n).mul(100).div(d);
function summarize(cells:Cell[],expected:number,threshold:number){
 const valid=cells.filter(c=>c.assessed>0);
 const assessed=valid.reduce((n,c)=>n+c.assessed,0),attained=valid.reduce((n,c)=>n+c.attained,0);
 const coverage=expected?valid.length/expected*100:0;
 // Synthetic release policy, not an approved national proficiency or disclosure rule.
 const available=expected>0&&coverage>=80&&assessed>=20&&!(attained>0&&attained<10)&&!(assessed-attained>0&&assessed-attained<10);
 const rate=available?decimal(attained,assessed):null;
 const gap=rate?Prisma.Decimal.max(new Prisma.Decimal(threshold).minus(rate),0):null;
 const individual=valid.filter(c=>c.assessed>=20&&!(c.attained>0&&c.attained<10)&&!(c.assessed-c.attained>0&&c.assessed-c.attained<10)).map(c=>decimal(c.attained,c.assessed)).sort((a,b)=>a.comparedTo(b));
 // No institution identities or min/max extrema are returned.
 const disparity=available&&individual.length>=5?{eligible:individual.length,median:individual[Math.floor((individual.length-1)/2)].toFixed(6),belowThreshold:individual.filter(n=>n.lt(threshold)).length}:null;
 return {reporting:valid.length,expected,coveragePercent:coverage.toFixed(2),assessed:available?assessed:null,attained:available?attained:null,rate:rate?.toFixed(6)??null,gap:gap?.toFixed(6)??null,status:!available?'INSUFFICIENT_EVIDENCE':rate!.lt(threshold)?'BELOW_THRESHOLD':'AT_OR_ABOVE_THRESHOLD',disparity};
}
export function seismograph(input:{cohort:Cohort;current:Sample;previous?:Sample;graph?:Graph;threshold:number}){
 if(!Number.isInteger(input.threshold)||input.threshold<1||input.threshold>100||Object.values(input.cohort).some(v=>!code(v))||input.previous?.periodId===input.current.periodId)throw Error('INVALID_ANALYSIS');
 const graph=input.graph?validateGraph(input.graph):null,current=prepare(input.current),previous=input.previous?prepare(input.previous):null;
 const nodes=new Map((graph?.nodes??[]).map(n=>[n.code,n]));
 const keys=[...new Set([...nodes.keys(),...current.keys(),...(previous?.keys()??[])])].sort();
 if(keys.length>300)throw Error('COMPETENCY_LIMIT');
 const results=keys.map(code=>{
  const now=current.get(code)??new Map<string,Cell>(),before=previous?.get(code)??new Map<string,Cell>();
  const summary=summarize([...now.values()],input.current.schoolIds.length,input.threshold);
  const matched=[...now.keys()].filter(id=>before.has(id)&&now.get(id)!.assessed>0&&before.get(id)!.assessed>0).sort();
  const eligibleMatched=input.previous?input.current.schoolIds.filter(id=>input.previous!.schoolIds.includes(id)).length:0;
  const a=summarize(matched.map(id=>now.get(id)!),eligibleMatched,input.threshold),b=summarize(matched.map(id=>before.get(id)!),eligibleMatched,input.threshold);
  const comparison=input.previous?{matchedInstitutions:matched.length,eligibleMatched,previousRate:b.rate,currentRate:a.rate,change:a.rate!==null&&b.rate!==null?new Prisma.Decimal(a.rate).minus(b.rate).toFixed(6):null,persistent:a.status==='BELOW_THRESHOLD'&&b.status==='BELOW_THRESHOLD'}:null;
  return {code,label:nodes.get(code)?.label??code,referenceStatus:nodes.has(code)?'REGISTERED':'UNMAPPED',prerequisites:nodes.get(code)?.prerequisites??[],summary,comparison,evidenceDigest:evidenceDigest([code,input.cohort,input.threshold,input.current.periodId,[...input.current.schoolIds].sort(),[...now.values()].map(c=>c.id).sort(),input.previous?.periodId??null,[...(input.previous?.schoolIds??[])].sort(),[...before.values()].map(c=>c.id).sort()])};
 });
 const byCode=new Map(results.map(r=>[r.code,r]));
 const findings=results.map(r=>{
  const prerequisiteGaps=r.prerequisites.filter(k=>byCode.get(k)?.summary.status==='BELOW_THRESHOLD');
  const recommendation=r.summary.status==='INSUFFICIENT_EVIDENCE'?'Collect or validate comparable assessment returns before interpreting attainment.':r.summary.status==='AT_OR_ABOVE_THRESHOLD'?'Continue monitoring this exact assessment cohort.':prerequisiteGaps.length?'Review the mapped prerequisite competencies and verify the learning gap with educators before selecting remediation.':'Review assessment evidence with educators and plan targeted competency practice; no individual misconception is established.';
  return {...r,prerequisiteGaps,recommendation};
 });
 return {cohort:input.cohort,threshold:input.threshold,policyVersion:1,graph,findings,lineageDigest:evidenceDigest({cohort:input.cohort,threshold:input.threshold,graph,findings})};
}
