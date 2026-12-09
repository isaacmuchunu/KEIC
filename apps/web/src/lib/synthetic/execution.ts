import type {Execution} from '../../features/interventions/execution/types';
import {fixtureInterventionId} from './interventions';
export const fixtureTaskId='demo-task',fixtureWorkerId='demo-worker';
export const fixtureArtifact='DEMO-EVIDENCE:staffing-review',fixtureHash='a'.repeat(64);
export function fixtureExecution(readOnly:boolean,state='ASSIGNED',version=9):Execution{
 const taskState=state==='ASSIGNED'?'PENDING':version>=12?'COMPLETED':'IN_PROGRESS';
 const milestone={key:1,title:'Validate establishment',dueAt:'2030-02-01T00:00:00Z'};
 return {id:fixtureInterventionId,version,state,readOnly,canAssign:!readOnly&&state==='APPROVED',canComplete:!readOnly&&version===12,assignees:readOnly?[]:[{id:fixtureWorkerId,label:'Synthetic worker'}],milestones:[milestone],tasks:state==='APPROVED'?[]:[{id:fixtureTaskId,milestoneKey:1,title:milestone.title,dueAt:milestone.dueAt,state:taskState,version:Math.max(0,version-9),attempt:1,assignedToMe:!readOnly,completedAt:version>=12?'2030-01-01T00:00:00Z':null,overdue:false,canStart:!readOnly&&taskState==='PENDING',canRecord:!readOnly&&taskState==='IN_PROGRESS',canComplete:!readOnly&&version===11,evidence:version>=11?[{id:'demo-proof',attempt:1,artifactRef:fixtureArtifact,artifactHash:fixtureHash,description:'Synthetic evidence reviewed',submittedAt:'2026-12-01T00:00:00Z'}]:[]}],synthetic:true,evidenceVerification:'DECLARED_METADATA_ONLY'};
}
