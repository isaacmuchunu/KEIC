import {api,params} from './http';
import type {DataQuery} from '../../features/data/types';
import type {QaRegister,VisitDetail,VisitInput,VisitResult,QaMutation} from '../../features/qa/types';
export function qaRepository(token:string,assignmentId:string,q:DataQuery){
 const base='/workspace/'+encodeURIComponent(assignmentId)+'/qa',path=(id:string)=>base+'/'+encodeURIComponent(id);
 return {list:(signal?:AbortSignal)=>api<QaRegister>(token,base+'?'+params(q),signal),detail:(id:string,signal?:AbortSignal)=>api<VisitDetail>(token,path(id)+'?'+params(q),signal),create:(input:VisitInput)=>api<VisitResult>(token,base,undefined,{...q,...input}),act:(id:string,input:QaMutation)=>api<VisitResult>(token,path(id)+'/actions',undefined,{...q,...input})};
}
export type QaRepository=ReturnType<typeof qaRepository>;
