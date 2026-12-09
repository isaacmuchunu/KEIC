import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {DecisionConfirmation} from '../../components/DecisionConfirmation';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {human,dateTime} from '../../lib/format';
import type {DataRepository} from '../../lib/api/data';
import type {BatchAction} from './types';
export function BatchDetailView({id,repo,onLogout}:{id:string;repo:DataRepository;onLogout:()=>void}){
 const resource=useScopedResource(id,true,async signal=>{const d=await repo.detail(id,signal);if(d.id!==id||!d.synthetic)throw Error();return d},onLogout);
 const mutation=useConfirmedMutation(onLogout);const [action,A]=useState<BatchAction|''>(''),[kind,K]=useState<'fact'|'issue'>('fact'),[target,T]=useState('');
 const d=resource.data;if(!d)return <ResourceState error={resource.error} onRetry={resource.reload}/>;
 return <div className="flex flex-col gap-4">
  {mutation.error&&<p role="alert" className="notice">{mutation.error}</p>}{mutation.message&&!mutation.error&&<p role="status" className="notice">{mutation.message}</p>}
  <Panel title={d.source.name} description={human(d.state)+' · '+d.rowCount+' rows · '+dateTime(d.createdAt)+' EAT'}><div className="p-4 text-sm"><code className="break-all">{d.id}</code>{d.upload&&<div className="mt-3 space-y-1 text-xs"><p>Received {d.upload.format} · {human(d.upload.template)} · {d.upload.parserVersion}</p><p className="break-all">Original upload SHA-256: <code>{d.upload.sha256}</code></p><p className="text-keic-muted">Digest preserved; original file bytes are not retained in this prototype.</p></div>}{d.correction&&<p>Replacement correction: {human(d.correction.state)}</p>}</div></Panel>
  <Panel title="Validation issues" description="Invalid batches remain quarantined; correction uses a validated replacement."><div className="table-scroll"><table><thead><tr><th>Issue ID</th><th>Reason</th><th>Severity</th><th>State</th></tr></thead><tbody>{d.issues.map(i=><tr key={i.id}><td className="font-mono text-xs">{i.id}</td><td>{human(i.reasonCode)}</td><td>{human(i.severity)}</td><td>{human(i.state)}</td></tr>)}</tbody></table></div>{!d.issues.length&&<p className="p-4 text-sm text-keic-muted">No issues recorded. Validation state still governs publication.</p>}</Panel>
  {!!d.facts.length&&<Panel title="Published fact revisions"><div className="table-scroll"><table><thead><tr><th>Fact ID</th><th>Revision</th><th>Dimensions</th></tr></thead><tbody>{d.facts.map(f=><tr key={f.id}><td className="font-mono text-xs">{f.id}</td><td>{f.revision}</td><td>{f.dimensionKey}</td></tr>)}</tbody></table></div></Panel>}
  {!!d.actions.length&&<Panel title="Batch workflow"><div className="p-4"><DecisionConfirmation key={d.state} label="Confirm batch action" busy={mutation.busy} ready={!!action&&d.actions.includes(action)} onSubmit={reason=>{if(action)void mutation.execute(async()=>{const r=await repo.action(id,action,reason);if(r.id!==id)throw Error();return r},()=>A(''),resource.reload)}}><label className="field">Batch action<select aria-label="Batch action" value={action} onChange={e=>A(e.target.value as BatchAction)}><option value="">Select action</option>{d.actions.map(a=><option key={a}>{a}</option>)}</select></label><p className="text-xs text-keic-muted">Publication is atomic and requires independent approval. Only rejection stores the entered reason in the existing batch service.</p></DecisionConfirmation></div></Panel>}
  {d.canRequestCorrection&&<Panel title="Request correction" description="Link this validated single-row replacement to an existing published fact or open issue in this scope."><div className="p-4"><DecisionConfirmation label="Request correction" busy={mutation.busy} ready={/^[0-9a-f-]{36}$/i.test(target)} onSubmit={reason=>void mutation.execute(()=>repo.correct({replacementBatchId:id,reason,...(kind==='fact'?{factId:target}:{issueId:target})}),()=>T(''),resource.reload)}><label className="field">Correction type<select value={kind} onChange={e=>K(e.target.value as 'fact'|'issue')}><option value="fact">Published fact</option><option value="issue">Validation issue</option></select></label><label className="field">Original record identifier<input value={target} onChange={e=>T(e.target.value)} required maxLength={36}/></label></DecisionConfirmation></div></Panel>}
  {d.truncated&&<p className="text-xs text-keic-muted">Issue or fact list limited to 500 records.</p>}
 </div>
}
