// Fail-closed pilot gate evaluation. Evidence is supplied by a trusted release process,
// never by a school user or HTTP request. This module does not grant runtime authority.
export const pilotGates=['A_DEPLOYMENT','B_DATABASE_RECOVERY','C_IDENTITY','D_DATA_PROTECTION','E_INTEGRATION','F_OPERATIONS','G_VALIDATION','H_ACCEPTANCE'] as const;
export type PilotGate=typeof pilotGates[number];
export interface GateEvidence{gate:PilotGate;releaseDigest:string;artifactDigest:string;reviewer:string;author:string;approved:boolean;expiresAt:string}
const digest=(v:string)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function evaluatePilotGates(releaseDigest:string,evidence:readonly GateEvidence[],now:Date){
 if(!digest(releaseDigest)||!Number.isFinite(+now))throw Error('Invalid release evaluation');
 const results=pilotGates.map(gate=>{
  const rows=evidence.filter(e=>e.gate===gate);
  const e=rows[0];
  const accepted=rows.length===1&&e.approved===true&&e.releaseDigest===releaseDigest&&digest(e.artifactDigest)&&typeof e.author==='string'&&!!e.author.trim()&&typeof e.reviewer==='string'&&!!e.reviewer.trim()&&e.author.trim()!==e.reviewer.trim()&&Number.isFinite(Date.parse(e.expiresAt))&&Date.parse(e.expiresAt)>+now;
  return {gate,accepted};
 });
 return {releaseDigest,results,eligibleForReview:results.every(r=>r.accepted),productionEnabled:false as const};
}
