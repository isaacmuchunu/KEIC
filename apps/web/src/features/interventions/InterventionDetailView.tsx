import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {date,dateTime,human} from '../../lib/format';
import type {InterventionRepository} from '../../lib/api/interventions';
import {ProposalRecord} from './ProposalRecord';
import {InterventionDecisionForm} from './InterventionDecisionForm';
import {ProposalEditor} from './ProposalEditor';
import {OutcomeView} from './outcomes/OutcomeView';
import {ExecutionView} from './execution/ExecutionView';
import type {MutationResult} from './types';
export function InterventionDetailView({id,repo,onLogout}:{id:string;repo:InterventionRepository;onLogout:()=>void}){
 const resource=useScopedResource(id,true,async signal=>{const r=await repo.detail(id,signal);if(r.intervention.id!==id||!r.synthetic||!r.proposals.length)throw Error();return r},onLogout);
 const mutation=useConfirmedMutation(onLogout);
 const [revise,setRevise]=useState(false),[tab,setTab]=useState<'proposal'|'execution'|'outcomes'>('proposal');
 const d=resource.data;
 if(!d)return <ResourceState error={resource.error} onRetry={resource.reload}/>;
 if(tab==='outcomes')return <div className="flex flex-col gap-4"><div><button className="secondary" onClick={()=>{setTab('proposal');resource.reload()}}>Return to proposal</button></div><OutcomeView id={id} repo={repo} onLogout={onLogout}/></div>;
 if(tab==='execution')return <div className="flex flex-col gap-4"><div><button className="secondary" onClick={()=>{setTab('proposal');resource.reload()}}>Return to proposal</button></div><ExecutionView id={id} repo={repo} onLogout={onLogout} onChanged={()=>{}}/></div>;
 if(revise&&d.canRevise)return <div className="flex flex-col gap-3"><div><button className="secondary" onClick={()=>setRevise(false)}>Return to proposal</button></div><ProposalEditor caseId={d.intervention.caseId} repo={repo} detail={d} onLogout={onLogout} onSaved={()=>{setRevise(false);resource.reload()}}/></div>;
 const submit=(write:()=>Promise<MutationResult>)=>void mutation.execute(async()=>{const r=await write();if(!r.synthetic||r.id!==id||r.version!==d.intervention.version+1)throw Error();return r},()=>{},resource.reload);
 return <div className="flex flex-col gap-4">
  {mutation.error&&<p role="alert" className="notice">{mutation.error}</p>}
  {mutation.message&&!mutation.error&&<p role="status" className="notice">{mutation.message}</p>}
  <Panel title={d.intervention.institution.name} description={human(d.intervention.category)+' · '+human(d.intervention.state)+' · Version '+d.intervention.version} actions={<div className="flex flex-wrap gap-2"><button className="secondary" disabled={mutation.busy} onClick={()=>setTab('execution')}>Implementation</button><button className="secondary" disabled={mutation.busy} onClick={()=>setTab('outcomes')}>Outcomes</button>{d.canRevise&&<button className="secondary" disabled={mutation.busy} onClick={()=>setRevise(true)}>Revise proposal</button>}</div>}>
   <p className="p-4 text-sm">Deadline: {date(d.intervention.deadline)} · Estimated costs are not expenditure.</p>
  </Panel>
  <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(260px,1fr)]">
   <div className="flex min-w-0 flex-col gap-4">{d.proposals.map(p=><ProposalRecord proposal={p} key={p.id}/>)}
    <Panel title="Intervention history"><ol className="m-0 list-none divide-y divide-keic-border p-0">{d.history.map(h=><li className="p-4 text-sm" key={h.sequence}><strong>{human(h.action)} · {human(h.toState)}</strong><p>{h.rationale}</p><small>{dateTime(h.occurredAt)} EAT</small></li>)}</ol>{d.truncated&&<p className="p-4 text-xs text-keic-muted">History or revisions truncated.</p>}</Panel>
   </div>
   <div className="min-w-0"><InterventionDecisionForm key={d.intervention.version} detail={d} busy={mutation.busy} onAction={input=>submit(()=>repo.act(id,input))} onDecision={input=>submit(()=>repo.decide(id,input))}/></div>
  </div>
 </div>;
}
