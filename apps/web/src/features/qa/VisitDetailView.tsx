import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {human,dateTime} from '../../lib/format';
import {VisitActionForm} from './VisitActionForm';
import {VisitHistory} from './VisitHistory';
import type {QaRepository} from '../../lib/api/qa';
export function VisitDetailView({id,repo,onLogout}:{id:string;repo:QaRepository;onLogout:()=>void}){
 const resource=useScopedResource(id,true,async signal=>{const r=await repo.detail(id,signal);if(r.id!==id||!r.synthetic)throw Error();return r},onLogout),mutation=useConfirmedMutation(onLogout);
 const d=resource.data;if(!d)return <ResourceState error={resource.error} onRetry={resource.reload}/>;
 return <div className="flex flex-col gap-4">
 {mutation.error&&<p role="alert" className="notice">{mutation.error}</p>}{mutation.message&&!mutation.error&&<p role="status" className="notice">{mutation.message}</p>}
 <Panel title={d.title} description={human(d.state)+' · Version '+d.version+' · Attempt '+d.attempt+' · '+dateTime(d.visitedAt)+' EAT'}><div className="p-4 text-sm"><p>{d.findings.length} findings · {d.evidenceVisible?'Restricted evidence access granted':'Restricted observations and evidence withheld'}</p><p className="mt-1 text-xs text-keic-muted">Synthetic standards and declared evidence metadata, not an official assessment.</p></div></Panel>
 <Panel title="Inspection findings"><div className="divide-y divide-keic-border">{d.findings.map(f=><article key={f.id} className="p-4"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm text-keic-navy">{f.title}</strong><span className="text-xs">{human(f.severity)} · {f.standardRef}</span></div>{f.observation&&<p className="mt-2 whitespace-pre-wrap break-words text-sm">{f.observation}</p>}{f.evidenceRef&&<p className="mt-2 break-all font-mono text-xs text-keic-muted">{f.evidenceRef} · {f.evidenceHash}</p>}</article>)}</div></Panel>
 {!!d.actions.length&&<VisitActionForm key={d.version} data={d} busy={mutation.busy} onAction={input=>void mutation.execute(async()=>{const r=await repo.act(id,input);if(r.id!==id||!r.synthetic||r.version!==d.version+1)throw Error();return r},()=>{},resource.reload)}/>}
 <VisitHistory data={d}/>
 </div>;
}
