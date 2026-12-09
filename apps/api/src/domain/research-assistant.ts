import {evidenceDigest} from './seismograph';
export type Intent='SUMMARY'|'COMPARE'|'RECOMMEND'|'EVIDENCE';
export function researchIntent(question:string):Intent|null{
 // Closed intent grammar: no arbitrary commands, generated SQL, remote requests or prompt execution.
 const q=question.trim().toLowerCase().replace(/[?!.]$/,'').replace(/\s+/g,' ');
 if(/^(summari[sz]e|explain|describe|what (?:is|are)) (?:the )?(?:selected )?(?:data|results|profile|findings|evidence|measures|indicators|performance|attainment)$/.test(q))return 'SUMMARY';
 if(/^(compare (?:the )?(?:selected )?(?:periods|results|performance)|how (?:has|have) (?:the )?(?:results|performance|measures) changed|what changed)$/.test(q))return 'COMPARE';
 if(/^(recommend (?:next steps|actions)|what should we (?:do|review) next|suggest (?:next steps|actions))$/.test(q))return 'RECOMMEND';
 if(/^(show (?:the )?(?:evidence|sources|provenance)|what is (?:the )?(?:source|evidence|provenance))$/.test(q))return 'EVIDENCE';
 return null;
}
type Measure={key:string;label:string;unit:string;status:string;value:string|null;reportingInstitutions:number;availableInstitutions:number};
type Profile={title:string;profile:string;filters:Record<string,string>;metrics:Measure[];quality:{eligibleInstitutions:number;observedInstitutions:number;excludedIncompleteInstitutions:number};comparison:{key:string;matchedInstitutions:number;before:string|null;after:string|null;absoluteChange:string|null;changeUnit:string}[]|null;lineageDigest:string;periodCode:string;previousPeriodCode:string|null;publicationVersion:number;rootId:string;periodId:string};
export function researchBrief(intent:Intent,p:Profile){
 const evidence=p.metrics.map((m,i)=>({id:'E'+(i+1),metric:m.key,label:m.label,status:m.status,value:m.value,unit:m.unit,reportingInstitutions:m.reportingInstitutions,availableInstitutions:m.availableInstitutions,expectedInstitutions:p.quality.eligibleInstitutions,periodCode:p.periodCode,publicationVersion:p.publicationVersion,dimensions:p.filters,digest:p.lineageDigest,comparison:p.comparison?.find(c=>c.key===m.key)??null}));
 const claims:{text:string;citations:string[]}[]=[];
 const fmt=(v:string,u:string)=>v+(u==='percent'?'%':' '+u.replaceAll('_',' '));
 for(const e of evidence){
  if(intent==='COMPARE'){
   const c=e.comparison;
   claims.push({text:c&&c.before!==null&&c.after!==null&&c.absoluteChange!==null?e.label+': '+fmt(c.before,e.unit)+' to '+fmt(c.after,e.unit)+'; change '+fmt(c.absoluteChange,c.changeUnit)+' across '+c.matchedInstitutions+' matched institutions.':e.label+': comparable change is unavailable.',citations:[e.id]});continue;
  }
  if(intent==='RECOMMEND'){
   claims.push({text:e.status!=='AVAILABLE'||e.value===null?'Validate reporting and resolve missing measurements for '+e.label+' before deciding on action.':'Review '+e.label+' with the responsible education officers against an approved target; this evidence does not by itself establish a cause or authorize action.',citations:[e.id]});continue;
  }
  if(intent==='EVIDENCE'){claims.push({text:e.label+' is derived from publication '+e.publicationVersion+', '+e.periodCode+', exact selected dimensions, with '+e.availableInstitutions+' institutions providing available measurements.',citations:[e.id]});continue;}
  claims.push({text:e.label+': '+(e.value===null?'unavailable':fmt(e.value,e.unit))+' ('+e.status.toLowerCase()+'); '+e.availableInstitutions+' of '+e.expectedInstitutions+' eligible institutions have available values.',citations:[e.id]});
 }
 return {intent,status:intent==='COMPARE'&&!p.comparison?'INSUFFICIENT_EVIDENCE':'ANSWERED',claims,evidence,limitations:['Synthetic governed publication only.','Missing measurements are not zero; partial values describe reporting institutions.','Comparisons are descriptive, not causal. No automatic operational action.'],answerDigest:evidenceDigest([intent,p.rootId,p.periodId,p.publicationVersion,p.lineageDigest,claims,evidence])};
}
