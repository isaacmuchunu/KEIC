import {Panel} from '../../../components/Panel';
import {ResourceState} from '../../../components/ResourceState';
import {DecisionConfirmation} from '../../../components/DecisionConfirmation';
import {useScopedResource} from '../../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../../hooks/useConfirmedMutation';
import type {InterventionRepository} from '../../../lib/api/interventions';
import type {MutationResult} from '../types';
import {MilestoneAssignment} from './MilestoneAssignment';
import {TaskCard} from './TaskCard';
export function ExecutionView({id,repo,onLogout,onChanged}:{id:string;repo:InterventionRepository;onLogout:()=>void;onChanged:()=>void}){
 const resource=useScopedResource(id,true,async signal=>{const r=await repo.execution(id,signal);if(r.id!==id||!r.synthetic||r.evidenceVerification!=='DECLARED_METADATA_ONLY')throw Error();return r},onLogout);
 const mutation=useConfirmedMutation(onLogout);
 const d=resource.data;
 if(!d)return <ResourceState error={resource.error} onRetry={resource.reload}/>;
 const submit=(write:()=>Promise<MutationResult>)=>void mutation.execute(async()=>{const r=await write();if(!r.synthetic||r.id!==id||r.version!==d.version+1)throw Error();return r},()=>{},()=>{resource.reload();onChanged()});
 const complete=d.tasks.filter(t=>t.state==='COMPLETED').length;
 return <div className="flex flex-col gap-4">
  {mutation.error&&<p className="notice" role="alert">{mutation.error}</p>}
  {mutation.message&&!mutation.error&&<p className="notice" role="status">{mutation.message}</p>}
  <Panel title="Implementation progress" description={d.readOnly?'Read-only geographic oversight':'Approved milestone execution'}>
   <div className="p-4"><strong className="text-2xl text-keic-navy tabular-nums">{complete} / {d.milestones.length}</strong><p className="text-xs text-keic-muted">Completed approved milestones</p><progress className="mt-3 h-2 w-full accent-keic-teal" aria-label="Completed milestones" max={Math.max(1,d.milestones.length)} value={complete}/><p className="mt-2 text-xs text-keic-muted">Completion is not evidence of educational improvement.</p></div>
  </Panel>
  {d.canAssign&&<MilestoneAssignment key={d.version} data={d} busy={mutation.busy} onAssign={input=>submit(()=>repo.assign(id,input))}/>}
  {!d.tasks.length&&!d.canAssign&&<p className="notice">No implementation tasks assigned.</p>}
  {d.tasks.map(t=><TaskCard key={t.id+':'+d.version} task={t} version={d.version} busy={mutation.busy} onTask={input=>submit(()=>repo.task(id,t.id,input))} onEvidence={input=>submit(()=>repo.evidence(id,t.id,input))}/>)}
  {d.canComplete&&<Panel title="Request independent verification" description="All current milestones have evidence. This does not establish a verified outcome."><div className="p-4"><DecisionConfirmation key={d.version} label="Request verification" busy={mutation.busy} onSubmit={rationale=>submit(()=>repo.complete(id,{expectedVersion:d.version,rationale}))}/></div></Panel>}
 </div>;
}
