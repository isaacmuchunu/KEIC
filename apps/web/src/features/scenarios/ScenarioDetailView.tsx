import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {DecisionConfirmation} from '../../components/DecisionConfirmation';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {human,dateTime} from '../../lib/format';
import {OptimisationProvenance} from './OptimisationProvenance';
import {ComparisonView} from './ComparisonView';
import type {ScenarioAction} from './types';
import type {ScenarioRepository} from '../../lib/api/scenarios';
export function ScenarioDetailView({id,repo,onLogout}:{id:string;repo:ScenarioRepository;onLogout:()=>void}){
 const resource=useScopedResource(id,true,async signal=>{const r=await repo.detail(id,signal);if(r.id!==id||!r.synthetic||r.operationalAction!==false)throw Error();return r},onLogout),mutation=useConfirmedMutation(onLogout);
 const [action,A]=useState<ScenarioAction|''>(''),d=resource.data;
 if(!d)return <ResourceState error={resource.error} onRetry={resource.reload}/>;
 return <div className="flex flex-col gap-4">
 {mutation.error&&<p role="alert" className="notice">{mutation.error}</p>}{mutation.message&&!mutation.error&&<p role="status" className="notice">{mutation.message}</p>}
 <Panel title={d.title} description={human(d.state)+' · Version '+d.version+' · '+dateTime(d.createdAt)+' EAT'}><div className="space-y-2 p-4 text-xs text-keic-muted"><p>Advisory review only. Approved does not mean approved to execute.</p><p className="break-all">Baseline digest: {d.baselineDigest}</p><p className="break-all">Result digest: {d.resultDigest}</p></div></Panel>
 {d.content?.optimisation&&<OptimisationProvenance value={d.content.optimisation}/>}
 {d.content?<ComparisonView content={d.content}/>:<p className="notice">Comparison withheld: the original baseline is no longer eligible or its integrity cannot be confirmed.</p>}
 {!!d.actions.length&&<Panel title="Independent scenario review"><div className="p-4"><DecisionConfirmation key={d.version} label="Record scenario decision" busy={mutation.busy} ready={!!action&&d.actions.includes(action)} onSubmit={reason=>{if(action)void mutation.execute(async()=>{const r=await repo.decide(id,action,d.version,reason);if(!r.synthetic||r.id!==id||r.version!==d.version+1)throw Error();return r},()=>A(''),resource.reload)}}><label className="field">Scenario decision<select value={action} onChange={e=>A(e.target.value as ScenarioAction)}><option value="">Select decision</option>{d.actions.map(a=><option key={a} value={a}>{human(a)}</option>)}</select></label><p className="text-xs text-keic-muted">Approval requires at least one alternative feasible under both assumptions. It confers no financial or staffing authority.</p></DecisionConfirmation></div></Panel>}
 <Panel title="Decision history"><div className="divide-y divide-keic-border">{d.events.map(e=><article key={e.sequence} className="p-4 text-sm"><div className="flex justify-between gap-2"><strong>{human(e.action)}</strong><small>{dateTime(e.createdAt)} EAT</small></div><p className="mt-2 whitespace-pre-wrap break-words">{e.rationale}</p></article>)}</div>{!d.events.length&&<p className="p-4 text-sm text-keic-muted">No decisions recorded.</p>}</Panel>
 </div>
}
