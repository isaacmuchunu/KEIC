import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {DecisionConfirmation} from '../../components/DecisionConfirmation';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {human,dateTime} from '../../lib/format';
import {MonitoringHistory} from './MonitoringHistory';
import {ValidationPanel} from '../forecast/ValidationPanel';
import type {ModelRepository} from '../../lib/api/models';
import type {ModelAction} from './types';
export function ModelDetailView({id,repo,onLogout}:{id:string;repo:ModelRepository;onLogout:()=>void}){
 const resource=useScopedResource(id,true,async signal=>{const r=await repo.detail(id,signal);if(!r.synthetic||r.id!==id||r.operationalAction!==false)throw Error();return r},onLogout),mutation=useConfirmedMutation(onLogout);
 const [action,A]=useState<ModelAction|''>(''),d=resource.data;
 if(!d)return <ResourceState error={resource.error} onRetry={resource.reload}/>;
 return <div className="flex flex-col gap-4">
 {mutation.error&&<p role="alert" className="notice">{mutation.error}</p>}{mutation.message&&!mutation.error&&<p role="status" className="notice">{mutation.message}</p>}
 <Panel title={d.title} description={human(d.state)+' · Version '+d.version} actions={<button className="secondary" disabled={mutation.busy} onClick={resource.reload}>Revalidate evidence</button>}><div className="space-y-3 p-4"><div className="grid gap-3 sm:grid-cols-3"><div><small>Model policy</small><strong className="block">{d.policyVersion}</strong></div><div><small>Publication</small><strong className="block">{d.publicationVersion}</strong></div><div><small>Current evidence status</small><strong className="block">{human(d.status)}</strong></div></div><p className="break-all text-xs">Evidence digest: {d.evidenceDigest}</p><p className="text-xs text-keic-muted">Approval covers this retrospective evidence only. Suspension withdraws its reviewed designation; no production model activation or deployment rollback is implied.</p></div></Panel>
 {d.evidence?<ValidationPanel data={d.evidence}/>:<p className="notice">Current evidence cannot be revalidated. Original evaluation metadata and decisions are retained.</p>}
 {!!d.actions.length&&<Panel title="Model evaluation decision"><div className="p-4"><DecisionConfirmation key={d.version} label="Record model decision" busy={mutation.busy} ready={!!action&&d.actions.includes(action)} onSubmit={reason=>{if(action)void mutation.execute(async()=>{const r=await repo.decide(id,action,d.version,reason);if(!r.synthetic||r.id!==id||r.version!==d.version+1)throw Error();return r},()=>A(''),resource.reload)}}><label className="field">Evaluation decision<select value={action} onChange={e=>A(e.target.value as ModelAction)}><option value="">Select action</option>{d.actions.map(a=><option key={a} value={a}>{human(a)}</option>)}</select></label></DecisionConfirmation></div></Panel>}
 {d.monitoring&&<MonitoringHistory items={d.monitoring}/>}
 <Panel title="Review history"><div className="divide-y divide-keic-border">{d.events.map(e=><article key={e.sequence} className="p-4 text-sm"><div className="flex justify-between gap-2"><strong>{human(e.action)}</strong><small>{dateTime(e.createdAt)} EAT</small></div><p className="mt-2 whitespace-pre-wrap break-words">{e.rationale}</p></article>)}</div>{!d.events.length&&<p className="p-4 text-sm text-keic-muted">No decisions recorded.</p>}</Panel>
 </div>
}
