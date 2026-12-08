import {EvaluationResult,RiskFeedbackLabel} from '@prisma/client';
export function reviewedMetrics(rows:readonly {result:EvaluationResult;label:RiskFeedbackLabel}[]){
 let tp=0,fp=0,tn=0,fn=0,inconclusive=0;
 for(const r of rows){
  if(!['BREACH','CLEAR'].includes(r.result)||r.label==='INCONCLUSIVE'){inconclusive++;continue;}
  if(r.result==='BREACH'){if(r.label==='CONDITION_PRESENT')tp++;else fp++;}
  else{if(r.label==='CONDITION_PRESENT')fn++;else tn++;}
 }
 const ratio=(n:number,d:number)=>d?Number((n/d).toFixed(6)):null;
 return {truePositive:tp,falsePositive:fp,trueNegative:tn,falseNegative:fn,inconclusive,conclusive:tp+fp+tn+fn,precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),falsePositiveRate:ratio(fp,fp+tn),interpretation:'REVIEWED_SAMPLE_ONLY_SELECTION_BIAS_NOT_VALIDATED_MODEL_PERFORMANCE'};
}
