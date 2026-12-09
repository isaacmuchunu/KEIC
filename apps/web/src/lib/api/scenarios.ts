import {api,params} from './http';
import type {Query} from '../../types';
import type {Mode,BaselineResponse,ScenarioCreate,ScenarioRegister,ScenarioDetail,ScenarioResult,ScenarioAction,OptimisationInput,OptimisationResult} from '../../features/scenarios/types';
export function scenarioRepository(token:string,assignmentId:string,q:Query){
 const scope={rootId:q.rootId,periodId:q.periodId,domain:q.domain,purpose:q.purpose};
 const base='/workspace/'+encodeURIComponent(assignmentId)+'/scenarios',path=(id:string)=>base+'/'+encodeURIComponent(id);
 const baseline=(mode:Mode)=>({...scope,metric:q.metric,dimensions:q.dimensions,publicationVersion:q.publicationVersion,mode});
 return {optimise:(mode:Mode,input:OptimisationInput)=>api<OptimisationResult>(token,base+'/optimise',undefined,{...baseline(mode),...input}),saveOptimisation:(mode:Mode,input:OptimisationInput&{title:string;requestId:string;proposalDigest:string})=>api<ScenarioResult>(token,base+'/optimise/save',undefined,{...baseline(mode),...input}),list:(signal?:AbortSignal)=>api<ScenarioRegister>(token,base+'?'+params(scope),signal),baseline:(mode:Mode,signal?:AbortSignal)=>api<BaselineResponse>(token,base+'/baseline?'+params(baseline(mode)),signal),create:(mode:Mode,input:ScenarioCreate)=>api<ScenarioResult>(token,base,undefined,{...baseline(mode),...input}),detail:(id:string,signal?:AbortSignal)=>api<ScenarioDetail>(token,path(id)+'?'+params(scope),signal),decide:(id:string,action:ScenarioAction,expectedVersion:number,rationale:string)=>api<ScenarioResult>(token,path(id)+'/actions',undefined,{...scope,action,expectedVersion,rationale})};
}
export type ScenarioRepository=ReturnType<typeof scenarioRepository>;
