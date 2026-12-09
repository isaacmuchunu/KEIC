import {useState} from 'react';
import {DecisionConfirmation} from '../../../components/DecisionConfirmation';
import type {EvidenceInput,Task} from './types';
export function EvidenceForm({task,version,busy,onSubmit}:{task:Task;version:number;busy:boolean;onSubmit:(input:EvidenceInput)=>void}){
 const [ref,R]=useState(''),[hash,H]=useState(''),[description,D]=useState('');
 const ready=/^DEMO-EVIDENCE:[A-Za-z0-9_-]{3,100}$/.test(ref)&&/^[a-f0-9]{64}$/.test(hash)&&description.trim().length>=10;
 return <div className="flex flex-col gap-3">
  <p className="notice">Synthetic evidence metadata only. The server does not store or verify artifact bytes. Do not enter personal or operational records.</p>
  <DecisionConfirmation label="Register evidence" busy={busy} ready={ready} onSubmit={rationale=>onSubmit({expectedVersion:version,taskVersion:task.version,rationale,artifactRef:ref,artifactHash:hash,description:description.trim()})}>
   <label className="field">Synthetic artifact reference<input required value={ref} onChange={e=>R(e.target.value)} placeholder="DEMO-EVIDENCE:reference" maxLength={114}/></label>
   <label className="field">Declared SHA-256<input required value={hash} onChange={e=>H(e.target.value)} maxLength={64} spellCheck={false}/></label>
   <label className="flex flex-col gap-1 text-xs font-semibold">Evidence description<textarea className="min-h-20 rounded-keic border border-keic-border p-2 text-sm font-normal" required value={description} onChange={e=>D(e.target.value)} maxLength={1000}/></label>
  </DecisionConfirmation>
 </div>;
}
