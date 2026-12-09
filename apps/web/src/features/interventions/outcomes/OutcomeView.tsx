import {useState} from 'react';
import {Panel} from '../../../components/Panel';
import {ResourceState} from '../../../components/ResourceState';
import {DecisionConfirmation} from '../../../components/DecisionConfirmation';
import {useScopedResource} from '../../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../../hooks/useConfirmedMutation';
import {human} from '../../../lib/format';
import type {InterventionRepository} from '../../../lib/api/interventions';
import type {MutationResult} from '../types';
import type {OutcomeAction} from './types';
import {OutcomeHistory} from './OutcomeHistory';
import {VerificationForm} from './VerificationForm';
export function OutcomeView({id,repo,onLogout}:{id:string;repo:InterventionRepository;onLogout:()=>void}){
 const resource=useScopedResource(id,true,async signal=>{const r=await repo.outcomes(id,signal);if(r.id!==id||!r.synthetic||r.interpretation!=='OBSERVATIONAL_NOT_CAUSAL')throw Error();return r},onLogout);
 const mutation=useConfirmedMutation(onLogout),[action,A]=useState<OutcomeAction|''>('');
 const d=resource.data;if(!d)return <ResourceState error={resource.error} onRetry={resource.reload}/>;
 const submit=(write:()=>Promise<MutationResult>)=>void mutation.execute(async()=>{const r=await write();if(!r.synthetic||r.id!==id||r.version!==d.version+1)throw Error();return r},()=>A(''),resource.reload);
 return <div className="flex flex-col gap-4">
  {mutation.error&&<p className="notice" role="alert">{mutation.error}</p>}{mutation.message&&!mutation.error&&<p className="notice" role="status">{mutation.message}</p>}
  <Panel title="Outcome measurement" description={human(d.state)+' · '+(d.readOnly?'Geographic oversight':'Institution workflow')}>
   <div className="grid grid-cols-2 gap-3 p-4"><div><small>Approved baseline</small><strong className="block text-2xl text-keic-navy">{d.baseline?.value??'—'}</strong><small className="text-keic-muted">{d.baseline?.period} · {d.baseline?.unit}</small></div><div><small>Target</small><strong className="block text-2xl text-keic-navy">{d.target??'—'}</strong><small className="text-keic-muted">{d.direction?human(d.direction):''}</small></div></div>
  </Panel>
  {d.canVerify&&<VerificationForm key={d.version} data={d} busy={mutation.busy} onVerify={input=>submit(()=>repo.verifyOutcome(id,input))}/>}
  {d.actions.length>0&&<Panel title="Closure and corrective work"><div className="p-4"><DecisionConfirmation key={d.version} label="Record corrective decision" busy={mutation.busy} ready={!!action&&d.actions.includes(action)} onSubmit={rationale=>{if(action)submit(()=>repo.correctOutcome(id,{expectedVersion:d.version,action,rationale}))}}><label className="field">Action<select aria-label="Corrective action" value={action} onChange={e=>A(e.target.value as OutcomeAction)}><option value="">Select action</option>{d.actions.map(a=><option key={a} value={a}>{human(a)}</option>)}</select></label><p className="text-xs text-keic-muted">Rework preserves prior evidence and the approved budget; new attempt evidence is required.</p></DecisionConfirmation></div></Panel>}
  <OutcomeHistory items={d.items}/>{d.truncated&&<p className="text-xs text-keic-muted">Bounded history or candidate list.</p>}
 </div>
}
