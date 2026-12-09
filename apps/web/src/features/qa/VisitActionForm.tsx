import {useState} from 'react';
import {DecisionConfirmation} from '../../components/DecisionConfirmation';
import {Panel} from '../../components/Panel';
import {human} from '../../lib/format';
import type {VisitDetail,QaAction,QaMutation} from './types';
const actionLabels:Record<QaAction,string>={submit:'Submit for review',issue:'Issue reviewed findings',submit_plan:'Submit corrective plan',accept_plan:'Accept corrective plan',record_completion:'Record implementation',verify:'Verify implementation',return_for_work:'Return for corrective work',close:'Close visit'};
export function VisitActionForm({data,busy,onAction}:{data:VisitDetail;busy:boolean;onAction:(input:QaMutation)=>void}){
 const [action,A]=useState<QaAction|''>(''),[fields,F]=useState<Record<string,{text:string;dueAt:string;ref:string;hash:string}>>({}),[reviewed,R]=useState(false);
 const get=(id:string)=>fields[id]??{text:'',dueAt:'',ref:'DEMO-EVIDENCE:',hash:''};
 const patch=(id:string,p:Partial<ReturnType<typeof get>>)=>F(prev=>({...prev,[id]:{...get(id),...p}}));
 const plan=action==='submit_plan',completion=action==='record_completion';
 const ready=!!action&&data.actions.includes(action)&&(!plan&&!completion||data.findings.every(f=>{const v=get(f.id);return v.text.trim().length>=10&&(plan?Number.isFinite(Date.parse(v.dueAt+'+03:00'))&&Date.parse(v.dueAt+'+03:00')>Date.now():/^DEMO-EVIDENCE:[a-zA-Z0-9._-]{1,100}$/.test(v.ref)&&/^[a-f0-9]{64}$/.test(v.hash))}))&&(action!=='verify'||reviewed);
 return <Panel title="Visit workflow" description="Server checks the current visit version, assignment and independent review."><div className="p-4"><DecisionConfirmation label={action?actionLabels[action]:'Record decision'} busy={busy} ready={ready} onSubmit={rationale=>{
 if(!action)return;
 onAction({action,expectedVersion:data.version,rationale,...(plan?{plan:data.findings.map(f=>({findingId:f.id,action:get(f.id).text.trim(),dueAt:new Date(get(f.id).dueAt+'+03:00').toISOString()}))}:{}),...(completion?{completion:data.findings.map(f=>({findingId:f.id,description:get(f.id).text.trim(),evidenceRef:get(f.id).ref,evidenceHash:get(f.id).hash}))}:{}),...(action==='verify'?{evidenceReviewed:reviewed}:{})});
 }}>
 <label className="field">Workflow action<select aria-label="QA workflow action" required value={action} onChange={e=>{A(e.target.value as QaAction);F({});R(false)}}><option value="">Select action</option>{data.actions.map(a=><option value={a} key={a}>{actionLabels[a]}</option>)}</select></label>
 {(plan||completion)&&data.findings.map(f=><div className="grid gap-3 rounded-keic border border-keic-border p-3 sm:grid-cols-2" key={f.id}><strong className="text-sm sm:col-span-2">{f.title} · {human(f.severity)}</strong><label className="field sm:col-span-2">{plan?'Corrective action':'Completion description'}<textarea required minLength={10} maxLength={1000} className="min-h-20 rounded-keic border border-keic-border p-2" value={get(f.id).text} onChange={e=>patch(f.id,{text:e.target.value})}/></label>
 {plan?<label className="field">Due date and time (EAT)<input type="datetime-local" required value={get(f.id).dueAt} onChange={e=>patch(f.id,{dueAt:e.target.value})}/></label>:<><label className="field">Evidence reference<input required pattern="DEMO-EVIDENCE:[a-zA-Z0-9._-]{1,100}" value={get(f.id).ref} onChange={e=>patch(f.id,{ref:e.target.value})}/></label><label className="field">Declared SHA-256<input required pattern="[a-f0-9]{64}" maxLength={64} value={get(f.id).hash} onChange={e=>patch(f.id,{hash:e.target.value})}/></label></>}
 </div>)}
 {action==='verify'&&<label className="flex gap-2 text-xs"><input type="checkbox" checked={reviewed} onChange={e=>R(e.target.checked)}/>I independently reviewed all findings, accepted corrective actions and implementation evidence. Evidence bytes are not verified by KEIC.</label>}
 </DecisionConfirmation></div></Panel>;
}
