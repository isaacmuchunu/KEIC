import {api,params} from './http';
import type {Bootstrap,Query,Report,SectionResponse,SectionName} from '../../types';
export type SectionQuery=Pick<Query,'rootId'|'periodId'|'publicationVersion'|'domain'|'purpose'>;
export interface WorkspaceRepository{
 exportReport(assignmentId:string,q:Query,signal?:AbortSignal):Promise<{filename:string;csv:string;synthetic:boolean}>;
 contexts(signal?:AbortSignal):Promise<Bootstrap>;
 report(assignmentId:string,q:Query,signal?:AbortSignal):Promise<Report>;
 section(assignmentId:string,section:SectionName,q:SectionQuery,signal?:AbortSignal):Promise<SectionResponse>;
}
// The authenticated HTTP repository is the only application implementation.
// No Prisma/browser database access and no silent fixture fallback.
export function workspaceRepository(token:string):WorkspaceRepository{
 return {
  exportReport:(id,q,signal)=>api<{filename:string;csv:string;synthetic:boolean}>(token,'/workspace/'+encodeURIComponent(id)+'/export?'+params(q),signal),
  contexts:signal=>api<Bootstrap>(token,'/workspace/contexts',signal),
  report:(id,q,signal)=>api<Report>(token,'/workspace/'+encodeURIComponent(id)+'/report?'+params(q),signal),
  section:(id,section,q,signal)=>api<SectionResponse>(token,'/workspace/'+encodeURIComponent(id)+'/sections/'+encodeURIComponent(section)+'?'+params(q),signal)
 };
}
