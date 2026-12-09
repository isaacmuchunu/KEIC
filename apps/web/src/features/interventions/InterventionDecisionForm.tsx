import {useState,type FormEvent} from 'react';
import {Panel} from '../../components/Panel';
import {human,money} from '../../lib/format';
import type {InterventionDetail,DecisionInput,WorkflowInput} from './types';
export function InterventionDecisionForm({detail:d,busy,onAction,onDecision}:{detail:InterventionDetail;busy:boolean;onAction:(input:WorkflowInput)=>void;onDecision:(input:DecisionInput)=>void}){
 const [action,A]=useState(''),[authority,U]=useState(''),[rationale,R]=useState(''),[confirm,C]=useState(false);
 const approval=['APPROVE','REJECT','REQUEST_REVISION'].includes(action);
 function submit(e:FormEvent){e.preventDefault();if(busy||!confirm||rationale.trim().length<5)return;
  const common={expectedVersion:d.intervention.version,rationale:rationale.trim()};
  if(approval&&d.authorities.some(a=>a.id===authority))onDecision({...common,proposalId:d.proposals[0].id,authorityId:authority,decision:action as DecisionInput['decision']});
  else if(d.actions.includes(action as WorkflowInput['action']))onAction({...common,action:action as WorkflowInput['action']});
 }
 return <Panel title="Workflow decision" description={d.stage?'Pending stage: '+human(d.stage):'Current proposal revision only'}>
  {d.readOnly||(!d.actions.length&&!d.authorities.length)?<p className="p-4 text-sm text-keic-muted">{d.readOnly?'Geographic workspace: read-only oversight.':'No decision is currently authorised.'}</p>:<form className="flex flex-col gap-4 p-4" onSubmit={submit}>
   <label className="field">Workflow action<select aria-label="Workflow action" value={action} onChange={e=>{A(e.target.value);C(false);U('')}} required disabled={busy}><option value="">Select action</option>{d.actions.map(a=><option key={a} value={a}>{human(a)}</option>)}{d.authorities.length>0&&['APPROVE','REJECT','REQUEST_REVISION'].map(a=><option key={a} value={a}>{human(a)}</option>)}</select></label>
   {approval&&<label className="field">Approval authority<select aria-label="Approval authority" value={authority} onChange={e=>{U(e.target.value);C(false)}} required disabled={busy}><option value="">Select authority</option>{d.authorities.map(a=><option key={a.id} value={a.id}>{human(a.action)} · Ceiling {money(a.monetaryLimit)}</option>)}</select></label>}
   <label className="flex flex-col gap-1 text-xs font-semibold">Decision rationale<textarea className="min-h-24 rounded-keic border border-keic-border p-2 text-sm font-normal" required minLength={5} maxLength={500} value={rationale} onChange={e=>{R(e.target.value);C(false)}} disabled={busy}/></label>
   <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirm} onChange={e=>C(e.target.checked)} disabled={busy}/>I confirm the selected action for proposal revision {d.proposals[0].revision}.</label>
   <button className="primary" type="submit" disabled={busy||!confirm||!action||rationale.trim().length<5||approval&&!authority}>{busy?'Submitting…':'Record decision'}</button>
  </form>}
 </Panel>;
}
