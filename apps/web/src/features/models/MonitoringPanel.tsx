import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {human,dateTime} from '../../lib/format';
import type {ModelRecord,MonitorResult} from './types';
import type {ModelRepository} from '../../lib/api/models';
export function MonitoringPanel({items,repo,onLogout}:{items:ModelRecord[];repo:ModelRepository;onLogout:()=>void}){
 const [selected,S]=useState<string[]>([]),[result,R]=useState<MonitorResult|null>(null),[confirm,C]=useState(false),mutation=useConfirmedMutation(onLogout);
 const valid=selected.filter(id=>items.some(r=>r.id===id));
 const toggle=(id:string,on:boolean)=>{S(v=>on?[...v,id]:v.filter(x=>x!==id));R(null);C(false)};
 const candidates=items.filter(r=>r.state==='APPROVED'||r.state==='SUSPENDED');
 return <Panel title="Portfolio evidence monitoring" description="Record a bounded, explicit revalidation of reviewed evaluations. Not continuous drift surveillance."><div className="space-y-4 p-4">
 {!candidates.length?<p className="text-sm text-keic-muted">No approved or suspended evaluations in this register.</p>:<><fieldset disabled={mutation.busy} className="m-0 border-0 p-0"><legend className="mb-2 text-sm font-semibold">Select up to ten evaluations</legend><div className="max-h-64 overflow-auto rounded-keic border border-keic-border divide-y divide-keic-border">{candidates.map(r=><label key={r.id} className="flex items-center gap-3 p-3 text-sm"><input type="checkbox" checked={valid.includes(r.id)} disabled={!valid.includes(r.id)&&valid.length>=10} onChange={e=>toggle(r.id,e.target.checked)}/><span className="min-w-0 flex-1 break-words">{r.title}<small className="block text-keic-muted">{human(r.state)} · Publication {r.publicationVersion}</small></span></label>)}</div></fieldset>
 <p className="text-xs text-keic-muted">{valid.length} of 10 selected. Checks are recorded with publication, evaluation version and actor assignment. Revalidation never changes review state or approves deployment.</p>
 <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirm} disabled={mutation.busy} onChange={e=>C(e.target.checked)}/>Record these evidence-monitoring checks in the audit history</label>
 <button className="primary" disabled={!confirm||!valid.length||mutation.busy} onClick={()=>{R(null);void mutation.execute(async()=>{const r=await repo.monitor(valid);if(!r.synthetic||r.operationalAction!==false||r.checks.length!==valid.length||new Set(r.checks.map(x=>x.evaluationId)).size!==valid.length||r.checks.some(x=>!valid.includes(x.evaluationId)))throw Error();return r},r=>{R(r);C(false)})}}>{mutation.busy?'Checking evidence…':'Run evidence checks'}</button></>}
 {mutation.error&&<p className="notice" role="alert">{mutation.error}</p>}
 {result&&<div role="status"><p className="mb-2 text-sm font-medium">{result.checks.length} monitoring checks recorded.</p><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[['Evidence reproduced','BASELINE_GATE_PASSED'],['Revalidation required','REVALIDATION_REQUIRED'],['Suspended','SUSPENDED'],['Baseline failed','BASELINE_GATE_FAILED'],['Not approved','NOT_APPROVED']].map(([name,status])=><div key={status} className="rounded-keic border border-keic-border p-3"><small className="text-keic-muted">{name}</small><strong className="block text-xl tabular-nums">{result.checks.filter(x=>x.status===status).length}</strong></div>)}</div><div className="table-scroll mt-3"><table><thead><tr><th>Evaluation</th><th>Status</th><th>Reason</th><th>Publication</th><th>Checked (EAT)</th></tr></thead><tbody>{result.checks.map(c=><tr key={c.id}><td>{c.title}</td><td>{human(c.status)}</td><td>{human(c.reason)}</td><td>{c.publicationVersion??'—'}</td><td>{dateTime(c.checkedAt)}</td></tr>)}</tbody></table></div></div>}
 </div></Panel>
}
