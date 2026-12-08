// Exploratory screening, not calibrated probabilities or approved operational thresholds.
export type Direction='LOWER'|'HIGHER';
const median=(xs:readonly number[])=>{const a=[...xs].sort((x,y)=>x-y),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2;};
const round=(x:number)=>Number(x.toFixed(6));
export const policy=Object.freeze({version:'E10-EXPLORATORY-v1',minimumBaseline:6,maximumBaseline:12,robustZ:3.5,ewmaLambda:0.3,ewmaLimit:3,minimumShiftZ:3.5,minimumSegment:3,minimumDistinctDomains:2});
export function screen(history:readonly number[],current:number,direction:Direction){
 if(!['LOWER','HIGHER'].includes(direction)||!Number.isFinite(current)||history.some(v=>!Number.isFinite(v)||Math.abs(v)>1e12)||Math.abs(current)>1e12||history.length>policy.maximumBaseline)throw Error('INVALID_SERIES');
 if(history.length<policy.minimumBaseline)return {status:'INSUFFICIENT_BASELINE' as const,baselineCount:history.length,signals:[]};
 const sign=direction==='HIGHER'?1:-1;
 const center=median(history),mad=median(history.map(x=>Math.abs(x-center))),scale=1.4826*mad;
 // Constant baselines cannot yield a defensible standardized score. Report separately, no automatic signal.
 if(scale<=1e-12*Math.max(1,Math.abs(center)))return {status:'DEGENERATE_BASELINE' as const,baselineCount:history.length,median:round(center),mad:round(mad),observed:round(current),signals:[]};
 const z=sign*(current-center)/scale;
 // EWMA starts at robust center, consumes historical observations then the held-out point.
 let ewma=center;for(const v of [...history,current])ewma=policy.ewmaLambda*v+(1-policy.ewmaLambda)*ewma;
 const ewmaScale=scale*Math.sqrt(policy.ewmaLambda/(2-policy.ewmaLambda)*(1-(1-policy.ewmaLambda)**(2*(history.length+1))));
 const ez=sign*(ewma-center)/ewmaScale;
 // Bounded retrospective split screening: fixed final three observations vs earlier segment.
 // No scan over arbitrary split points, no p-value or inferred causal change date.
 const series=[...history,current],tail=series.slice(-policy.minimumSegment),head=series.slice(0,-policy.minimumSegment);
 const shift=sign*(median(tail)-median(head))/scale;
 const signals=[{method:'ROBUST_MAD',score:round(z),threshold:policy.robustZ,detected:z>=policy.robustZ},{method:'ROBUST_EWMA',score:round(ez),threshold:policy.ewmaLimit,detected:ez>=policy.ewmaLimit},{method:'RECENT_SEGMENT_SHIFT',score:round(shift),threshold:policy.minimumShiftZ,detected:shift>=policy.minimumShiftZ}];
 return {status:'EVALUATED' as const,baselineCount:history.length,median:round(center),mad:round(mad),observed:round(current),direction,signals,flagged:signals.some(s=>s.detected),interpretation:'EXPLORATORY_NOT_CALIBRATED'};
}
export function corroborate(rows:readonly {domain:string;status:string;flagged?:boolean}[]){
 const domains=new Set(rows.map(r=>r.domain));if(domains.size!==rows.length||rows.length<2||rows.length>5)throw Error('DISTINCT_DOMAINS_REQUIRED');
 const eligible=rows.filter(r=>r.status==='EVALUATED'),flagged=eligible.filter(r=>r.flagged===true);
 return {status:eligible.length<policy.minimumDistinctDomains?'INSUFFICIENT_DOMAINS':flagged.length>=policy.minimumDistinctDomains?'CONCURRENT_SIGNALS':'NO_CONCURRENT_SIGNALS',eligibleDomains:eligible.length,flaggedDomains:flagged.map(r=>r.domain).sort(),unavailableDomains:rows.filter(r=>r.status!=='EVALUATED').map(r=>r.domain).sort(),interpretation:'CO_OCCURRENCE_NOT_CAUSATION_OR_PROBABILITY'};
}
