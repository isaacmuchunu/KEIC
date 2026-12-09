import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import type {InterventionRepository} from '../../lib/api/interventions';
import {ProposalForm} from './ProposalForm';
import type {InterventionDetail} from './types';
export function ProposalEditor({caseId,repo,detail,onSaved,onLogout}:{caseId:string;repo:InterventionRepository;detail?:InterventionDetail;onSaved:(id:string)=>void;onLogout:()=>void}){
 const data=useScopedResource(caseId,true,async signal=>{const r=await repo.recommend(caseId,signal);if(r.caseId!==caseId||!r.synthetic||r.operationalAction!==false)throw Error();return r;},onLogout);
 const mutation=useConfirmedMutation(onLogout);
 if(!data.data)return <ResourceState error={data.error} onRetry={data.reload}/>;
 const recommendation=data.data;
 return <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(240px,1fr)]">
  <div className="min-w-0">
   {mutation.error?<div className="notice" role="alert">{mutation.error} Return to the register and check current records before attempting another submission.</div>:<ProposalForm recommendation={recommendation} prior={detail?.proposals[0]} deadline={detail?.intervention.deadline} busy={mutation.busy} onSubmit={input=>void mutation.execute(async()=>{
    const r=detail?await repo.revise(detail.intervention.id,detail.intervention.version,input):await repo.create(caseId,recommendation.category,input);
    if(!r.synthetic||!r.id||r.version!==(detail?detail.intervention.version+1:0)||detail&&r.id!==detail.intervention.id)throw Error();return r;
   },r=>onSaved(r.id))}/>}
  </div>
  <Panel title="Advisory recommendations" description="Suggestions only; no automatic resource allocation."><ol className="m-0 flex flex-col gap-3 p-4 pl-8 text-sm">{recommendation.actions.map(a=><li key={a}>{a}</li>)}</ol><p className="p-4 text-xs text-keic-muted">The baseline and target must be compatible. Financial estimates require separate authority where applicable.</p></Panel>
 </div>;
}
