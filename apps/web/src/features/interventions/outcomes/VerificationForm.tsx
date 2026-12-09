import {useState} from 'react';
import {Panel} from '../../../components/Panel';
import {DecisionConfirmation} from '../../../components/DecisionConfirmation';
import type {OutcomeDetail,OutcomeDecision,VerifyInput} from './types';
export function VerificationForm({data:d,busy,onVerify}:{data:OutcomeDetail;busy:boolean;onVerify:(input:VerifyInput)=>void}){
 const [id,I]=useState(''),[decision,D]=useState<OutcomeDecision|' '>(' '),[limitations,L]=useState(''),[reviewed,R]=useState(false);
 const candidate=d.candidates.find(c=>c.id===id);
 return <Panel title="Independent outcome decision" description="Candidate eligibility is revalidated by the server.">
 <div className="p-4">{!d.candidates.length?<p className="text-sm text-keic-muted">No later compatible published snapshot candidate. Publish a genuine post-completion observation; a correction of the baseline is not sufficient.</p>:<DecisionConfirmation label="Record outcome" busy={busy} ready={!!candidate&&decision!==' '&&reviewed&&limitations.trim().length>=10} onSubmit={rationale=>{if(decision!==' ')onVerify({expectedVersion:d.version,rationale,followupId:id,decision,limitations:limitations.trim(),evidenceReviewed:reviewed})}}>
  <label className="field">Follow-up snapshot<select aria-label="Follow-up snapshot" value={id} onChange={e=>I(e.target.value)} required><option value="">Select candidate</option>{d.candidates.map(c=><option key={c.id} value={c.id}>{c.period.code} · Publication {c.publication.version} · {c.value}</option>)}</select></label>
  <label className="field">Outcome decision<select aria-label="Outcome decision" value={decision} onChange={e=>D(e.target.value as OutcomeDecision)} required><option value=" ">Select decision</option><option value="ACCEPTED">Accept</option><option value="REJECTED">Reject</option><option value="INCONCLUSIVE">Inconclusive</option></select></label>
  <label className="flex flex-col gap-1 text-xs font-semibold">Measurement limitations<textarea className="min-h-24 rounded-keic border border-keic-border p-2 text-sm font-normal" minLength={10} maxLength={1000} required value={limitations} onChange={e=>L(e.target.value)}/></label>
  <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={reviewed} onChange={e=>R(e.target.checked)}/>I independently reviewed current implementation evidence. Artifact bytes have not been verified by KEIC.</label>
 </DecisionConfirmation>}</div></Panel>
}
