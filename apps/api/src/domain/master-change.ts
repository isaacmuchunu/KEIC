// Pure registry change planning: deliberately excludes automatic creation, jurisdiction transfer and deletion.
export interface MasterProposal{schoolId:string;currentName:string;proposedName:string;currentLevels:readonly string[];proposedLevels:readonly string[];currentJurisdiction:string;proposedJurisdiction:string;observedAt:string}
import {educationLevels} from './education-levels';
import {createHash} from 'node:crypto';
export function masterChangeDigest(p:MasterProposal):string{
 const validLevels=(v:readonly string[])=>Array.isArray(v)&&v.length>0&&new Set(v).size===v.length&&v.every(x=>educationLevels.some(l=>l===x));
 const validName=(v:string)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=120&&!/^[=+@-]|[\u0000-\u001f]/.test(v);
 if(!p.schoolId||!p.currentJurisdiction||p.currentJurisdiction!==p.proposedJurisdiction||!validName(p.currentName)||!validName(p.proposedName)||!validLevels(p.currentLevels)||!validLevels(p.proposedLevels)||!Number.isFinite(Date.parse(p.observedAt)))throw Error('Unsupported registry change');
 return createHash('sha256').update(JSON.stringify([p.schoolId,p.currentName,p.proposedName,[...p.currentLevels].sort(),[...p.proposedLevels].sort(),p.currentJurisdiction,new Date(p.observedAt).toISOString()])).digest('hex');
}
export function assertMasterApproval(p:MasterProposal,submittedBy:string,reviewedBy:string,approvedDigest:string,current:Pick<MasterProposal,'schoolId'|'currentName'|'currentLevels'|'currentJurisdiction'>){
 if(!submittedBy||!reviewedBy||submittedBy===reviewedBy||masterChangeDigest(p)!==approvedDigest||current.schoolId!==p.schoolId||current.currentName!==p.currentName||current.currentJurisdiction!==p.currentJurisdiction||JSON.stringify([...current.currentLevels].sort())!==JSON.stringify([...p.currentLevels].sort()))throw Error('Independent approval or baseline check failed');
}
