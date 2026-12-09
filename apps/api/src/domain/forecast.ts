// Matched-term, one-year-ahead retrospective evaluation. No causal or operational inference.
export const forecastPolicy=Object.freeze({version:'E13-FORECAST-v1',minimumYears:12,maximumYears:16,minimumTraining:5,selectionYears:3,holdoutYears:4,horizonYears:1,band:'MAX_ABSOLUTE_HOLDOUT_ERROR_NOT_CALIBRATED'});
export const forecastMeasures=['ENROLMENT','STAFF_REQUIREMENT','FACILITY_OCCUPANCY'] as const;
export type ForecastMeasure=typeof forecastMeasures[number];
export const forecastMetric:Record<ForecastMeasure,string>={ENROLMENT:'reported_enrolment',STAFF_REQUIREMENT:'teacher_coverage',FACILITY_OCCUPANCY:'capacity_utilisation'};
export type ForecastMethod='NAIVE'|'DRIFT';
const round=(x:number)=>Number(x.toFixed(6));
export function predict(method:ForecastMethod,history:readonly number[]){
 if(history.length<2||history.some(v=>!Number.isFinite(v)||v<0||v>1e12))throw Error('INVALID_HISTORY');
 const last=history.at(-1)!;
 return Math.max(0,method==='NAIVE'?last:last+(last-history[0])/(history.length-1));
}
export interface Observation{year:number;value:number}
export function forecast(history:readonly Observation[]){
 const p=forecastPolicy,n=history.length;
 if(n<p.minimumYears||n>p.maximumYears||history.some((v,i)=>!Number.isSafeInteger(v.year)||v.year<1900||v.year>2200||!Number.isFinite(v.value)||v.value<0||v.value>1e12||i>0&&v.year!==history[i-1].year+1))throw Error('INVALID_MATCHED_SERIES');
 const values=history.map(v=>v.value),selectionStart=n-p.holdoutYears-p.selectionYears,holdoutStart=n-p.holdoutYears;
 const score=(method:ForecastMethod,start:number,end:number)=>Array.from({length:end-start},(_,j)=>{const i=start+j,estimate=predict(method,values.slice(0,i));return {year:history[i].year,actual:values[i],estimate,error:estimate-values[i]};});
 const mae=(rows:{error:number}[])=>rows.reduce((s,r)=>s+Math.abs(r.error),0)/rows.length;
 const naiveSelection=score('NAIVE',selectionStart,holdoutStart),driftSelection=score('DRIFT',selectionStart,holdoutStart);
 const naiveMAE=mae(naiveSelection),driftMAE=mae(driftSelection);
 // Holdout is never used to choose the method. Prefer the simpler baseline on ties.
 const method:ForecastMethod=driftMAE+1e-9<naiveMAE?'DRIFT':'NAIVE';
 const held=score(method,holdoutStart,n),baseline=score('NAIVE',holdoutStart,n),holdoutMAE=mae(held),baselineMAE=mae(baseline);
 const radius=Math.max(...held.map(r=>Math.abs(r.error))),estimate=predict(method,values);
 const baselinePassed=holdoutMAE<=baselineMAE+1e-9;
 // An exploratory range, NOT a calibrated confidence/prediction interval. Do not replace a failed model using the holdout.
 return {method,selection:{count:p.selectionYears,naiveMAE:round(naiveMAE),driftMAE:round(driftMAE)},holdout:{count:p.holdoutYears,mae:round(holdoutMAE),rmse:round(Math.sqrt(held.reduce((s,r)=>s+r.error*r.error,0)/held.length)),baselineMAE:round(baselineMAE),bias:round(held.reduce((s,r)=>s+r.error,0)/held.length),rows:held.map((r,i)=>({year:r.year,actual:round(r.actual),estimate:round(r.estimate),baseline:round(baseline[i].estimate)}))},baselinePassed,projection:baselinePassed?{year:history.at(-1)!.year+1,estimate:round(estimate),lower:round(Math.max(0,estimate-radius)),upper:round(estimate+radius),bandType:p.band}:null};
}
