import {useState,type FormEvent} from 'react';
import {Panel} from '../../components/Panel';
import {human,dateTime} from '../../lib/format';
import type {CaseAction,CaseDetail,CaseMutation} from './types';
const assignmentAction=(a:CaseAction)=>a==='assign'||a==='escalate';
const evidenceAction=(a:CaseAction)=>a==='verify'||a==='dismiss'||a==='resolve';
export function CaseActionForm({detail,busy,onSubmit}:{detail:CaseDetail;busy:boolean;onSubmit:(value:CaseMutation)=>void}){
 const [action,setAction]=useState<CaseAction|''>('');
 const [rationale,setRationale]=useState('');
 const [owner,setOwner]=useState(''),[deadline,setDeadline]=useState(''),[evidence,setEvidence]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const options=detail.evidence.filter(e=>!e.indicator.suppressed&&e.result===(action==='resolve'?'CLEAR':'BREACH'));
 const valid=action!==''&&detail.actions.includes(action)&&rationale.trim().length>=5&&confirmed&&
  (!assignmentAction(action)||(!!owner&&!!deadline&&Number.isFinite(Date.parse(deadline+'+03:00'))&&Date.parse(deadline+'+03:00')>Date.now()))&&
  (!evidenceAction(action)||options.some(e=>e.id===evidence));
 function submit(e:FormEvent){
  e.preventDefault();if(!valid||!action||busy)return;
  onSubmit({action,expectedVersion:detail.case.version,rationale:rationale.trim(),
   ...(assignmentAction(action)?{ownerId:owner,dueAt:new Date(deadline+'+03:00').toISOString()}:{}),
   ...(evidenceAction(action)?{evidenceId:evidence}:{})});
 }
 if(detail.readOnly||!detail.actions.length)return <Panel title="Case actions"><p className="p-4 text-sm text-keic-muted">{detail.readOnly?'Geographic workspace: read-only investigation.':'No action is currently authorised for this assignment and case state.'}</p></Panel>;
 return <Panel title="Record a decision" description="Server-authorised actions only. Every decision is audited.">
  <form className="flex flex-col gap-4 p-4" onSubmit={submit}>
   <label className="field">Action<select aria-label="Action" value={action} onChange={e=>{setAction(e.target.value as CaseAction);setConfirmed(false);setEvidence('');setOwner('');setDeadline('')}} disabled={busy} required><option value="">Select action</option>{detail.actions.map(a=><option key={a} value={a}>{human(a)}</option>)}</select></label>
   {action&&assignmentAction(action)&&<>
    <label className="field">Assigned officer<select value={owner} onChange={e=>{setOwner(e.target.value);setConfirmed(false)}} disabled={busy} required><option value="">Select authorised officer</option>{detail.assignees.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
    <label className="field">Review deadline (EAT)<input type="datetime-local" value={deadline} onChange={e=>{setDeadline(e.target.value);setConfirmed(false)}} disabled={busy} required/></label>
   </>}
   {action&&evidenceAction(action)&&<label className="field">Supporting evaluation<select value={evidence} onChange={e=>{setEvidence(e.target.value);setConfirmed(false)}} required disabled={busy}><option value="">Select compatible evidence</option>{options.map(e=><option key={e.id} value={e.id}>{human(e.result)} · v{e.indicator.publication.version} · {dateTime(e.evaluatedAt)}</option>)}</select>{!options.length&&<span className="text-xs text-keic-muted">No matching evaluation available.</span>}</label>}
   <label className="flex flex-col gap-1 text-xs font-medium text-keic-ink">Decision rationale<textarea className="min-h-24 w-full rounded-keic border border-keic-border bg-white p-2 text-sm" value={rationale} onChange={e=>{setRationale(e.target.value);setConfirmed(false)}} maxLength={500} minLength={5} required disabled={busy}/><span className="text-right text-keic-muted">{rationale.length}/500</span></label>
   <label className="flex items-start gap-2 text-xs leading-relaxed"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/> I have reviewed the evidence and confirm this decision for case version {detail.case.version}.</label>
   <button className="primary" disabled={!valid||busy} type="submit">{busy?'Submitting…':'Submit decision'}</button>
  </form>
 </Panel>;
}
