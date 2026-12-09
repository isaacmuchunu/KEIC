import {predict,forecastPolicy,type ForecastMethod,type Observation} from './forecast';
export const assurancePolicy='E23-ASSURANCE-v1';
export type Limits={maxWapeBps:number;maxDisparityBps:number;maxRevisionBps:number};
export type Series={method:ForecastMethod;observations:Observation[];measurementSupportDigest:string;lineageDigest:string};
const round=(x:number)=>Math.round(x*1e6)/1e6;
export function validateLimits(l:Limits){
 if([l.maxWapeBps,l.maxDisparityBps,l.maxRevisionBps].some(n=>!Number.isSafeInteger(n)||n<0||n>10000))throw Error('INVALID_ASSURANCE_LIMIT');
}
function validateSeries(s:Series){
 if(!['NAIVE','DRIFT'].includes(s.method)||s.observations.length<12||s.observations.length>16||!(/^[a-f0-9]{64}$/.test(s.measurementSupportDigest)&&/^[a-f0-9]{64}$/.test(s.lineageDigest))||s.observations.some((o,i)=>!Number.isInteger(o.year)||o.year<1900||o.year>2200||!Number.isFinite(o.value)||o.value<0||o.value>1e12||i>0&&o.year!==s.observations[i-1].year+1))throw Error('INVALID_ASSURANCE_SERIES');
}
export function fixedMethodScore(s:Series,method:ForecastMethod){
 validateSeries(s);if(!['NAIVE','DRIFT'].includes(method))throw Error('INVALID_METHOD');
 const values=s.observations.map(o=>o.value),start=values.length-forecastPolicy.holdoutYears;
 const rows=values.slice(start).map((actual,j)=>{const i=start+j,estimate=predict(method,values.slice(0,i));return {year:s.observations[i].year,actual,estimate,error:estimate-actual};});
 const sum=rows.reduce((a,r)=>a+r.actual,0),abs=rows.reduce((a,r)=>a+Math.abs(r.error),0),bias=rows.reduce((a,r)=>a+r.error,0);
 return {method,holdoutCount:rows.length,mae:round(abs/rows.length),wapeBps:sum>0?round(abs/sum*10000):null,biasBps:sum>0?round(bias/sum*10000):null};
}
export function fairnessAudit(method:ForecastMethod,applicable:boolean,groups:{M:Series|null;F:Series|null},limits:Limits){
 validateLimits(limits);
 const withheld={groups:[],disparityBps:null};
 if(!applicable)return {status:'NOT_APPLICABLE' as const,...withheld};
 if(!groups.M||!groups.F)return {status:'INSUFFICIENT_EVIDENCE' as const,...withheld};
 const m=groups.M,f=groups.F;validateSeries(m);validateSeries(f);
 if(m.observations.length!==f.observations.length||m.observations.some((o,i)=>o.year!==f.observations[i].year||o.value<20||f.observations[i].value<20))return {status:'INSUFFICIENT_EVIDENCE' as const,...withheld};
 const ms=fixedMethodScore(m,method),fs=fixedMethodScore(f,method);
 if(ms.wapeBps===null||fs.wapeBps===null)return {status:'INSUFFICIENT_EVIDENCE' as const,...withheld};
 const disparityBps=round(Math.abs(ms.wapeBps-fs.wapeBps));
 return {status:disparityBps<=limits.maxDisparityBps?'WITHIN_LIMIT' as const:'LIMIT_EXCEEDED' as const,groups:[{code:'M',wapeBps:ms.wapeBps,biasBps:ms.biasBps},{code:'F',wapeBps:fs.wapeBps,biasBps:fs.biasBps}],disparityBps};
}
export function revisionAudit(original:Series,current:Series,limits:Limits){
 validateLimits(limits);validateSeries(original);validateSeries(current);
 if(original.measurementSupportDigest!==current.measurementSupportDigest||original.observations.length!==current.observations.length||original.observations.some((o,i)=>o.year!==current.observations[i].year))return {status:'INCOMPARABLE' as const,revisionBps:null,currentScore:null,originalScore:null};
 const reference=original.observations.reduce((n,x)=>n+x.value,0),delta=original.observations.reduce((n,x,i)=>n+Math.abs(x.value-current.observations[i].value),0);
 const revisionBps=reference>0?round(delta/reference*10000):delta===0?0:null;
 const originalScore=fixedMethodScore(original,original.method),currentScore=fixedMethodScore(current,original.method);
 const passed=revisionBps!==null&&revisionBps<=limits.maxRevisionBps&&currentScore.wapeBps!==null&&currentScore.wapeBps<=limits.maxWapeBps;
 return {status:passed?'WITHIN_LIMIT' as const:'LIMIT_EXCEEDED' as const,revisionBps,originalScore,currentScore};
}
export function reviewGate(score:ReturnType<typeof fixedMethodScore>,fairness:ReturnType<typeof fairnessAudit>,limits:Limits){
 validateLimits(limits);return score.wapeBps!==null&&score.wapeBps<=limits.maxWapeBps&&['NOT_APPLICABLE','WITHIN_LIMIT'].includes(fairness.status);
}
