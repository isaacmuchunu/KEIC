import {api,params} from './http';
import type {Query} from '../../types';
import type {Measure} from '../../features/forecast/types';
import type {ModelAction,ModelResult,ModelRegister,ModelDetail,MonitorResult} from '../../features/models/types';
export function modelRepository(token:string,assignmentId:string,q:Query){
 const scope={rootId:q.rootId,periodId:q.periodId,domain:q.domain,purpose:q.purpose};
 const base='/workspace/'+encodeURIComponent(assignmentId)+'/models',path=(id:string)=>base+'/'+encodeURIComponent(id);
 return {monitor:(evaluationIds:string[])=>api<MonitorResult>(token,base+'/monitor',undefined,{...scope,evaluationIds}),list:(signal?:AbortSignal)=>api<ModelRegister>(token,base+'?'+params(scope),signal),detail:(id:string,signal?:AbortSignal)=>api<ModelDetail>(token,path(id)+'?'+params(scope),signal),create:(v:{title:string;measure:Measure;historyYears:number;requestId:string;evidenceDigest:string})=>api<ModelResult>(token,base,undefined,{...scope,metric:q.metric,dimensions:q.dimensions,publicationVersion:q.publicationVersion,...v}),decide:(id:string,action:ModelAction,expectedVersion:number,rationale:string)=>api<ModelResult>(token,path(id)+'/actions',undefined,{...scope,action,expectedVersion,rationale})};
}
export type ModelRepository=ReturnType<typeof modelRepository>;
