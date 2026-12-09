import {Panel} from '../../components/Panel';
import {dateTime,human,money} from '../../lib/format';
import type {Proposal} from './types';
export function ProposalRecord({proposal:p}:{proposal:Proposal}){
 return <Panel title={p.title} description={'Proposal revision '+p.revision}>
  <div className="flex flex-col gap-4 p-4 text-sm">
   <div><h3>Rationale</h3><p className="mt-1 whitespace-pre-wrap break-words">{p.rationale}</p></div>
   <div><h3>Expected outcome</h3><p className="mt-1 whitespace-pre-wrap break-words">{p.expectedOutcome}</p></div>
   <dl className="m-0 grid grid-cols-2 gap-3"><div><dt className="text-xs text-keic-muted">Estimated cost</dt><dd className="m-0 font-semibold">{p.estimatedCost===null?'—':money(p.estimatedCost)}</dd></div><div><dt className="text-xs text-keic-muted">Approved proposal target</dt><dd className="m-0 font-semibold">{p.targetValue??'—'} {p.targetDirection?human(p.targetDirection):''}</dd></div></dl>
   <div><h3>Milestones</h3><ol className="pl-5">{p.actionPlan.milestones.map(m=><li key={m.key} className="py-1">{m.title} · {dateTime(m.dueAt)} EAT</li>)}</ol></div>
   <div><h3>Recorded decisions</h3>{p.decisions.length?p.decisions.map(d=><div key={d.stage} className="mt-2 border-t border-keic-border pt-2"><strong>{human(d.stage)} · {human(d.decision)}</strong><p>{d.rationale}</p><small>{dateTime(d.decidedAt)} EAT</small></div>):<p className="text-keic-muted">No decision yet.</p>}</div>
  </div>
 </Panel>;
}
