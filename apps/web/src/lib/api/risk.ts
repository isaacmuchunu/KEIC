import {api,params} from './http';
import type {SectionQuery} from './workspace';
import type {CaseDetail,CaseMutation,CaseMutationResult} from '../../features/risk/types';
const path=(assignmentId:string,id:string)=>'/workspace/'+encodeURIComponent(assignmentId)+'/cases/'+encodeURIComponent(id);
export function riskRepository(token:string){
 return {
  detail:(assignmentId:string,id:string,q:SectionQuery,signal?:AbortSignal)=>
   api<CaseDetail>(token,path(assignmentId,id)+'?'+params(q),signal),
  act:(assignmentId:string,id:string,q:SectionQuery,mutation:CaseMutation)=>
   api<CaseMutationResult>(token,path(assignmentId,id)+'/actions',undefined,{...q,...mutation})
 };
}
