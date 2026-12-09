import {api,params} from './http';
import type {Query} from '../../types';
import type {ReportRegister,ReportDetail,ReportCreate,ReportResult,ReportAction,ReportFormat,ReportDownload} from '../../features/reporting/types';
export function reportingRepository(token:string,assignmentId:string,q:Query){
 const scope={rootId:q.rootId,periodId:q.periodId,domain:q.domain,purpose:q.purpose};
 const base='/workspace/'+encodeURIComponent(assignmentId)+'/reports',path=(id:string)=>base+'/'+encodeURIComponent(id);
 return {list:(signal?:AbortSignal)=>api<ReportRegister>(token,base+'?'+params(scope),signal),detail:(id:string,signal?:AbortSignal)=>api<ReportDetail>(token,path(id)+'?'+params(scope),signal),
 create:(input:ReportCreate)=>api<ReportResult>(token,base,undefined,{...scope,metric:q.metric,dimensions:q.dimensions,publicationVersion:q.publicationVersion,...input}),
 act:(id:string,action:ReportAction,expectedVersion:number,rationale:string)=>api<ReportResult>(token,path(id)+'/actions',undefined,{...scope,action,expectedVersion,rationale}),
 download:(id:string,format:ReportFormat,signal?:AbortSignal)=>api<ReportDownload>(token,path(id)+'/download?'+params({...scope,format}),signal)};
}
export type ReportingRepository=ReturnType<typeof reportingRepository>;
