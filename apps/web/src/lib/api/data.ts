import {api,params} from './http';
import type {DataQuery,DataRegister,BatchDetail,BatchInput,SpreadsheetInput,SchoolMasterPreview,CorrectionInput,BatchAction,BatchResult} from '../../features/data/types';
export function dataRepository(token:string,assignmentId:string,q:DataQuery){
 const base='/workspace/'+encodeURIComponent(assignmentId)+'/data';
 const path=(id:string)=>base+'/'+encodeURIComponent(id);
 return {masterPreview:(input:SpreadsheetInput)=>api<SchoolMasterPreview>(token,base+'/school-master/preview',undefined,{...q,...input}),list:(signal?:AbortSignal)=>api<DataRegister>(token,base+'?'+params(q),signal),detail:(id:string,signal?:AbortSignal)=>api<BatchDetail>(token,path(id)+'?'+params(q),signal),file:(input:SpreadsheetInput)=>api<BatchResult>(token,base+'/file',undefined,{...q,...input}),create:(input:BatchInput)=>api<BatchResult>(token,base,undefined,{...q,...input}),action:(id:string,action:BatchAction,reason:string)=>api<BatchResult>(token,path(id)+'/actions',undefined,{...q,action,reason}),correct:(input:CorrectionInput)=>api<BatchResult>(token,base+'/corrections',undefined,{...q,...input})};
}
export type DataRepository=ReturnType<typeof dataRepository>;
