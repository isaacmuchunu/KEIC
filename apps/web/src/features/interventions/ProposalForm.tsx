import {useState,type FormEvent} from 'react';
import {Panel} from '../../components/Panel';
import {MilestoneEditor} from './MilestoneEditor';
import {human} from '../../lib/format';
import type {Proposal,ProposalInput,Recommendation} from './types';
const toLocal=(s:string|null|undefined)=>s?new Date(Date.parse(s)+3*3600000).toISOString().slice(0,16):'';
const iso=(s:string)=>new Date(s+'+03:00').toISOString();
export function ProposalForm({recommendation,prior,deadline:priorDeadline,busy,onSubmit}:{recommendation:Recommendation;prior?:Proposal;deadline?:string|null;busy:boolean;onSubmit:(input:ProposalInput)=>void}){
 const [title,T]=useState(prior?.title??''),[rationale,R]=useState(prior?.rationale??''),[outcome,O]=useState(prior?.expectedOutcome??'');
 const [cost,C]=useState(prior?.estimatedCost??''),[target,V]=useState(prior?.targetValue??''),[deadline,D]=useState(toLocal(priorDeadline));
 const [evidence,E]=useState(prior?.evidenceEvaluationId??''),[confirmed,F]=useState(false);
 const [milestones,M]=useState(prior?.actionPlan.milestones.map(m=>({title:m.title,dueAt:toLocal(m.dueAt)}))??[{title:'',dueAt:''}]);
 const [validation,setValidation]=useState('');
 const selected=recommendation.evidence.find(e=>e.id===evidence);
 const operator=selected?.ruleVersion.operator;
 const direction=operator==='LT'||operator==='LTE'?'HIGHER':operator==='GT'||operator==='GTE'?'LOWER':null;
 function submit(e:FormEvent){
  e.preventDefault();setValidation('');
  if(busy||!confirmed||!selected||!direction)return;
  const end=Date.parse(deadline+'+03:00'),now=Date.now();
  if(!Number.isFinite(end)||end<=now||milestones.some(m=>{const d=Date.parse(m.dueAt+'+03:00');return !Number.isFinite(d)||d<=now||d>end||m.title.trim().length<3;})){setValidation('Deadline and all milestones must be in the future; milestones must not exceed the deadline.');return;}
  if(title.trim().length<5||rationale.trim().length<10||outcome.trim().length<10){setValidation('Enter the required title, rationale and expected outcome.');return;}
  onSubmit({title:title.trim(),rationale:rationale.trim(),expectedOutcome:outcome.trim(),estimatedCost:cost,targetValue:target,targetDirection:direction,evidenceEvaluationId:evidence,deadline:iso(deadline),milestones:milestones.map(m=>({title:m.title.trim(),dueAt:iso(m.dueAt)}))});
 }
 const change=(setter:(v:string)=>void)=>(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>)=>{setter(e.target.value);F(false)};
 return <Panel title={prior?'Revise proposal':'Draft intervention proposal'} description="A draft does not authorise expenditure or operational action.">
  <form onSubmit={submit} className="flex flex-col gap-4 p-4">
   <fieldset disabled={busy} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
    <div className="text-xs text-keic-muted">Category: {human(recommendation.category)}</div>
    <label className="field">Baseline evaluation<select aria-label="Baseline evaluation" required value={evidence} onChange={change(E)}><option value="">Select recorded breach</option>{recommendation.evidence.map(e=><option key={e.id} value={e.id}>Publication {e.indicator.publication.version} · Value {e.indicator.value}</option>)}</select></label>
    <label className="field">Proposal title<input required minLength={5} maxLength={150} value={title} onChange={change(T)}/></label>
    <label className="flex flex-col gap-1 text-xs font-semibold">Rationale<textarea className="min-h-24 rounded-keic border border-keic-border p-2 text-sm font-normal" required minLength={10} maxLength={2000} value={rationale} onChange={change(R)}/></label>
    <label className="flex flex-col gap-1 text-xs font-semibold">Expected outcome<textarea className="min-h-20 rounded-keic border border-keic-border p-2 text-sm font-normal" required minLength={10} maxLength={1000} value={outcome} onChange={change(O)}/></label>
    <div className="grid gap-3 sm:grid-cols-2">
     <label className="field">Estimated cost (KES)<input inputMode="decimal" pattern="[0-9]{1,16}(\.[0-9]{1,2})?" required value={cost} onChange={change(C)} placeholder="0 for no-cost proposal"/></label>
     <label className="field">Target value<input inputMode="decimal" pattern="[0-9]{1,18}(\.[0-9]{1,6})?" required value={target} onChange={change(V)}/></label>
     <label className="field">Target direction<input readOnly value={direction?human(direction):'Select compatible evidence'}/></label>
     <label className="field">Completion deadline (EAT)<input type="datetime-local" required value={deadline} onChange={change(D)}/></label>
    </div>
    <MilestoneEditor items={milestones} onChange={m=>{M(m);F(false)}} busy={busy}/>
    <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmed} onChange={e=>F(e.target.checked)}/>I confirm this proposal, estimated cost and target are ready for human review.</label>
   </fieldset>
   {validation&&<p role="alert" className="text-sm text-red-700">{validation}</p>}
   <button type="submit" className="primary" disabled={busy||!confirmed||!direction}>{busy?'Saving…':prior?'Save new revision':'Save draft'}</button>
  </form>
 </Panel>;
}
