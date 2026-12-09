import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {DecisionConfirmation} from '../../components/DecisionConfirmation';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {human,dateTime} from '../../lib/format';
import {ReportComposer} from './ReportComposer';
import {ReportPreview} from './ReportPreview';
import {ReportDownloads} from './ReportDownloads';
import type {ReportingRepository} from '../../lib/api/reporting';
import type {Query} from '../../types';
import type {ReportAction} from './types';
export function ReportDetailView({id,repo,q,onLogout,onOpen}:{id:string;repo:ReportingRepository;q:Query;onLogout:()=>void;onOpen:(id:string)=>void}){
 const resource=useScopedResource(id,true,async signal=>{const r=await repo.detail(id,signal);if(r.id!==id||!r.synthetic)throw Error();return r},onLogout),mutation=useConfirmedMutation(onLogout);
 const [action,A]=useState<ReportAction|''>(''),[revise,R]=useState(false);
 const d=resource.data;if(!d)return <ResourceState error={resource.error} onRetry={resource.reload}/>;
 return <div className="flex flex-col gap-4">
 {mutation.error&&<p role="alert" className="notice">{mutation.error}</p>}{mutation.message&&!mutation.error&&<p role="status" className="notice">{mutation.message}</p>}
 <Panel title={d.title} description={human(d.state)+' · Revision '+d.revision+' · Workflow version '+d.version} actions={d.canRevise&&<button className="secondary" disabled={mutation.busy} onClick={()=>R(!revise)}>{revise?'Cancel revision':'Create successor'}</button>}><div className="p-4 text-xs text-keic-muted">Record {d.id} · Created {dateTime(d.createdAt)} EAT</div></Panel>
 {revise&&d.canRevise&&<ReportComposer q={q} prior={d} busy={mutation.busy} onCreate={input=>void mutation.execute(async()=>{const r=await repo.create(input);if(!r.synthetic||r.state!=='DRAFT'||r.version!==0||r.id===id)throw Error();return r},r=>onOpen(r.id),resource.reload)}/>}
 <ReportPreview report={d}/>
 {!!d.actions.length&&<Panel title="Report approval workflow"><div className="p-4"><DecisionConfirmation key={d.version} label="Record report decision" busy={mutation.busy} ready={!!action&&d.actions.includes(action)} onSubmit={rationale=>{if(action)void mutation.execute(async()=>{const r=await repo.act(id,action,d.version,rationale);if(!r.synthetic||r.id!==id||r.version!==d.version+1)throw Error();return r},()=>A(''),resource.reload)}}><label className="field">Report decision<select aria-label="Report decision" value={action} required onChange={e=>A(e.target.value as ReportAction)}><option value="">Select action</option>{d.actions.map(a=><option key={a} value={a}>{human(a)}</option>)}</select></label><p className="text-xs text-keic-muted">Publication is internal and synthetic. No external release or distribution is authorised.</p></DecisionConfirmation></div></Panel>}
 {d.canDownload&&<ReportDownloads id={id} repo={repo} onLogout={onLogout}/>}
 <Panel title="Decision history"><div className="divide-y divide-keic-border">{d.events.map(e=><article className="p-4 text-sm" key={e.sequence}><div className="flex justify-between gap-2"><strong>{human(e.action)}</strong><small>{dateTime(e.createdAt)} EAT</small></div><p className="text-xs text-keic-muted">{human(e.fromState)} → {human(e.toState)} · Version {e.sequence}</p><p className="mt-2 whitespace-pre-wrap break-words">{e.rationale}</p></article>)}</div>{!d.events.length&&<p className="p-4 text-sm text-keic-muted">No decisions recorded.</p>}</Panel>
 </div>;
}
