import {api,params} from './http';
import type {Query} from '../../types';
import type {ForecastResult,Measure} from '../../features/forecast/types';
export function forecastRepository(token:string,assignmentId:string,q:Query){
 return {evaluate:(measure:Measure,historyYears:number,signal?:AbortSignal)=>api<ForecastResult>(token,'/workspace/'+encodeURIComponent(assignmentId)+'/forecast?'+params({rootId:q.rootId,periodId:q.periodId,domain:q.domain,purpose:q.purpose,publicationVersion:q.publicationVersion,metric:q.metric,dimensions:q.dimensions,measure,historyYears}),signal)};
}
