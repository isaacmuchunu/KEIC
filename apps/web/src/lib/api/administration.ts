import {api,params} from './http';
import type {DataQuery} from '../../features/data/types';
import type {Administration,Activity} from '../../features/administration/types';
export function administrationRepository(token:string,assignmentId:string,q:DataQuery){
 const root='/workspace/'+encodeURIComponent(assignmentId),scope={administratorAssignmentId:assignmentId,domain:q.domain,purpose:q.purpose};
 return {read:(signal?:AbortSignal)=>api<Administration>(token,root+'/administration?'+params(q),signal),activity:(signal?:AbortSignal)=>api<Activity>(token,root+'/activity?'+params(q),signal),school:(d:{jurisdictionId:string;code:string;name:string;levels:string[]})=>api<{id:string}>(token,'/admin/institutions',undefined,{...scope,...d}),source:(d:{code:string;name:string;refreshHours:number})=>api<{id:string}>(token,'/admin/sources',undefined,{...scope,...d,sensitivity:'INTERNAL'}),grant:(d:{principalId:string;roleId:string;institutionId?:string;jurisdictionId?:string;expiresAt:string})=>api<{id:string}>(token,'/admin/assignments',undefined,{...scope,...d,sensitivity:'INTERNAL'}),revoke:(id:string)=>api<{revoked:boolean}>(token,'/admin/assignments/revoke',undefined,{...scope,assignmentId:id})};
}
export type AdminRepository=ReturnType<typeof administrationRepository>;
