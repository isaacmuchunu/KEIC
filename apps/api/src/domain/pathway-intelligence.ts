import {validatePayload,canonical} from './import-validation';
import {createHash} from 'node:crypto';
export type School={id:string;code:string;name:string};
export type PathwayRow={id:string;institutionId:string;payload:Record<string,unknown>};
export const pathwayDigest=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
type Measure={value:number|null;reporting:number;expected:number;status:'AVAILABLE'|'PARTIAL'|'UNAVAILABLE'};
function count(rows:readonly Record<string,unknown>[],expected:number,field:string):Measure{
 const values=rows.flatMap(r=>typeof r[field]==='number'?[r[field] as number]:[]);
 const value=values.length?values.reduce((s,n)=>s+n,0):null;
 return {value,reporting:values.length,expected,status:!values.length?'UNAVAILABLE':values.length===expected?'AVAILABLE':'PARTIAL'};
}
function ratio(n:Measure,d:Measure){
 return n.value===null||d.value===null||d.value===0||n.reporting!==d.reporting?null:n.value/d.value*100;
}
function select(schools:readonly School[],rows:readonly PathwayRow[],recordType:'DEMAND'|'OFFER',gradeCode:string,pathwayCode:string,combinationCode:string){
 const ids=new Set(schools.map(s=>s.id)),index=new Map<string,PathwayRow>();
 if(ids.size!==schools.length||schools.length>5000||rows.length>10000)throw Error('PATHWAY_SCOPE_LIMIT');
 for(const row of rows){
  if(!ids.has(row.institutionId)||index.has(row.institutionId)||validatePayload('PATHWAY',row.payload).length||row.payload.recordType!==recordType||row.payload.gradeCode!==gradeCode||row.payload.pathwayCode!==pathwayCode||row.payload.combinationCode!==combinationCode)throw Error('PATHWAY_INTEGRITY');
  index.set(row.institutionId,row);
 }
 return index;
}
export function pathwayAnalysis(input:{pathwayCode:string;combinationCode:string;gradeCode:string;demandSchools:School[];offerSchools:School[];demandRows:PathwayRow[];offerRows:PathwayRow[];alignedDemand:boolean;includeResources:boolean;page:number}){
 if(!['G10','G11','G12'].includes(input.gradeCode)||!Number.isSafeInteger(input.page)||input.page<0||input.page>49||input.alignedDemand&&input.gradeCode!=='G10')throw Error('INVALID_PATHWAY_QUERY');
 const demand=select(input.demandSchools,input.demandRows,'DEMAND','G9',input.pathwayCode,input.combinationCode);
 const offers=select(input.offerSchools,input.offerRows,'OFFER',input.gradeCode,input.pathwayCode,input.combinationCode);
 const demandData=[...demand.values()].map(r=>r.payload),offerData=[...offers.values()].map(r=>r.payload);
 const d=(f:string)=>count(demandData,input.demandSchools.length,f),o=(f:string)=>count(offerData,input.offerSchools.length,f);
 const desired=d('demand'),confirmed=d('confirmed'),unresolved=d('unresolved'),capacity=o('capacity'),enrolled=o('enrolled');
 const derived=(a:string,b:string)=>count(offerData.map(r=>({value:typeof r[a]==='number'&&typeof r[b]==='number'?Math.max((r[a] as number)-(r[b] as number),0):null})),input.offerSchools.length,'value');
 const resource=(a:string,b:string)=>input.includeResources?{required:o(a),available:o(b),localDeficit:derived(a,b)}:null;
 const ordered=[...new Map([...input.demandSchools,...input.offerSchools].map(s=>[s.id,s])).values()].sort((a,b)=>a.code.localeCompare(b.code)||a.id.localeCompare(b.id));
 const rows=ordered.slice(input.page*100,input.page*100+100).map(s=>{
  const d=demand.get(s.id)?.payload,o=offers.get(s.id)?.payload;
  return {id:s.id,code:s.code,name:s.name,demandEligible:input.demandSchools.some(x=>x.id===s.id),offerEligible:input.offerSchools.some(x=>x.id===s.id),demand:d?.demand??null,confirmed:d?.confirmed??null,unresolved:d?.unresolved??null,capacity:o?.capacity??null,enrolled:o?.enrolled??null,teacherDeficit:input.includeResources&&typeof o?.teacherRequired==='number'&&typeof o.teacherDeployed==='number'?Math.max(o.teacherRequired-o.teacherDeployed,0):null,roomDeficit:input.includeResources&&typeof o?.roomRequired==='number'&&typeof o.roomReady==='number'?Math.max(o.roomRequired-o.roomReady,0):null};
 });
 const comparable=input.alignedDemand&&desired.status==='AVAILABLE'&&capacity.status==='AVAILABLE';
 return {demand:{firstChoice:desired,confirmed,unresolved,confirmedPercent:ratio(confirmed,desired),unresolvedPercent:ratio(unresolved,desired)},offer:{capacity,enrolled,utilisationPercent:ratio(enrolled,capacity),localVacancies:derived('capacity','enrolled'),localOverCapacity:derived('enrolled','capacity'),offeringInstitutions:offerData.length?offerData.filter(r=>Number(r.capacity)>0||Number(r.enrolled)>0).length:null},resources:{teachers:resource('teacherRequired','teacherDeployed'),rooms:resource('roomRequired','roomReady')},comparison:{status:comparable?'AVAILABLE':input.alignedDemand?'INCOMPLETE_REPORTING':'NOT_ALIGNED',grossDemandMinusCapacity:comparable?desired.value!-capacity.value!:null},rows,page:input.page,totalRows:ordered.length,lineageDigest:pathwayDigest({pathwayCode:input.pathwayCode,combinationCode:input.combinationCode,gradeCode:input.gradeCode,demandSchools:input.demandSchools.map(x=>x.id).sort(),offerSchools:input.offerSchools.map(x=>x.id).sort(),demandFacts:input.demandRows.map(x=>x.id).sort(),offerFacts:input.offerRows.map(x=>x.id).sort(),alignedDemand:input.alignedDemand,includeResources:input.includeResources})};
}
