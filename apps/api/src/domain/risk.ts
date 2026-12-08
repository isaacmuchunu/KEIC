import {Prisma,ComparisonOperator,EvaluationResult} from '@prisma/client';
import {createHash} from 'node:crypto';
import {canonical} from './import-validation';
type Decimal=Prisma.Decimal;
type Rule={operator:ComparisonOperator;threshold:Decimal;minimumCoverage:Decimal;maxAgeHours:number|null};
type Evidence={value:Decimal|null;reportingCount:number;expectedCount:number;suppressed:boolean;status:string;oldestObservation:Date|null;eligible:boolean};
export function evaluateThreshold(rule:Rule,e:Evidence,asOf:Date){
 const result=(outcome:EvaluationResult,reason:string,value:Decimal|null=null,coverage:Decimal|null=null)=>({result:outcome,reason,observedValue:value,coverage});
 if(e.suppressed||e.status==='SUPPRESSED')return result('SUPPRESSED','DISCLOSURE_SUPPRESSION');
 if(!e.eligible||e.status!=='AVAILABLE'||!e.value?.isFinite()||!Number.isSafeInteger(e.expectedCount)||!Number.isSafeInteger(e.reportingCount)||e.expectedCount<=0||e.reportingCount<0||e.reportingCount>e.expectedCount)return result('INSUFFICIENT_DATA','INELIGIBLE_OR_INCOMPLETE_EVIDENCE');
 const coverage=new Prisma.Decimal(e.reportingCount).mul(100).div(e.expectedCount);
 if(coverage.lt(rule.minimumCoverage))return result('INSUFFICIENT_DATA','COVERAGE_BELOW_THRESHOLD',null,coverage);
 if(!e.oldestObservation||!Number.isFinite(+asOf)||!Number.isFinite(+e.oldestObservation)||e.oldestObservation>asOf||rule.maxAgeHours===null||(+asOf-+e.oldestObservation)/3600000>rule.maxAgeHours)return result('INSUFFICIENT_DATA','STALE_OR_UNKNOWN_OBSERVATION',null,coverage);
 const cmp=e.value.cmp(rule.threshold);
 const breach=({LT:cmp<0,LTE:cmp<=0,GT:cmp>0,GTE:cmp>=0,EQ:cmp===0})[rule.operator];
 return result(breach?'BREACH':'CLEAR',breach?'APPROVED_THRESHOLD_BREACHED':'APPROVED_THRESHOLD_NOT_BREACHED',e.value,coverage);
}
// Include purpose and period: never merge cases across distinct processing contexts or cohorts.
export function caseFingerprint(ruleId:string,scopeKey:string,purpose:string,periodId:string,dimensionKey:string){
 return createHash('sha256').update(canonical({ruleId,scopeKey,purpose,periodId,dimensionKey})).digest('hex');
}
