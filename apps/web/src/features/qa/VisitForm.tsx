import {useState,type FormEvent} from 'react';
import {Plus,Trash2} from 'lucide-react';
import {Panel} from '../../components/Panel';
import type {QaRegister,FindingInput,VisitInput} from './types';
const blank=():FindingInput=>({standardRef:'DEMO-',severity:'MEDIUM',title:'',observation:'',evidenceRef:'DEMO-EVIDENCE:',evidenceHash:''});
export function VisitForm({data,busy,onCreate}:{data:QaRegister;busy:boolean;onCreate:(input:VisitInput)=>void}){
 const [institutionId,I]=useState(''),[title,T]=useState(''),[visitedAt,V]=useState(''),[findings,F]=useState<FindingInput[]>([blank()]),[confirm,C]=useState(false);
 const patch=(n:number,p:Partial<FindingInput>)=>F(old=>old.map((f,i)=>i===n?{...f,...p}:f));
 function submit(e:FormEvent){e.preventDefault();const date=Date.parse(visitedAt+'+03:00');if(!busy&&confirm&&institutionId&&Number.isFinite(date))onCreate({institutionId,title:title.trim(),visitedAt:new Date(date).toISOString(),findings});}
 return <Panel title="Record an inspection visit" description="Synthetic standards only. Do not enter real learner or personnel details.">
 <form className="flex flex-col gap-4 p-4" onSubmit={submit}><fieldset disabled={busy} onChange={()=>C(false)} className="m-0 flex flex-col gap-4 border-0 p-0">
 <div className="grid gap-3 sm:grid-cols-2"><label className="field">Institution<select required value={institutionId} onChange={e=>I(e.target.value)}><option value="">Select institution</option>{data.institutions.map(s=><option key={s.id} value={s.id}>{s.name} · {s.code}</option>)}</select></label><label className="field">Visit time (EAT)<input type="datetime-local" required value={visitedAt} onChange={e=>V(e.target.value)}/></label><label className="field sm:col-span-2">Visit title<input required minLength={5} maxLength={180} value={title} onChange={e=>T(e.target.value)}/></label></div>
 {findings.map((f,n)=><div key={n} className="rounded-keic border border-keic-border"><div className="flex items-center justify-between border-b border-keic-border bg-keic-canvas px-3 py-2"><strong className="text-sm">Finding {n+1}</strong><button type="button" aria-label={'Remove finding '+(n+1)} className="text-button" disabled={findings.length===1} onClick={()=>{F(v=>v.filter((_,i)=>i!==n));C(false)}}><Trash2 size={15}/></button></div><div className="grid gap-3 p-3 sm:grid-cols-2">
 <label className="field">Draft standard reference<input required pattern="DEMO-[A-Z0-9-]{1,80}" value={f.standardRef} onChange={e=>patch(n,{standardRef:e.target.value})}/></label>
 <label className="field">Severity<select value={f.severity} onChange={e=>patch(n,{severity:e.target.value})}>{['LOW','MEDIUM','HIGH','CRITICAL'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label className="field sm:col-span-2">Finding title<input required minLength={5} maxLength={180} value={f.title} onChange={e=>patch(n,{title:e.target.value})}/></label>
 <label className="field sm:col-span-2">Restricted observation<textarea className="min-h-24 rounded-keic border border-keic-border p-2" required minLength={10} maxLength={1500} value={f.observation} onChange={e=>patch(n,{observation:e.target.value})}/></label>
 <label className="field">Evidence reference<input required pattern="DEMO-EVIDENCE:[a-zA-Z0-9._-]{1,100}" value={f.evidenceRef} onChange={e=>patch(n,{evidenceRef:e.target.value})}/></label><label className="field">Declared SHA-256<input required pattern="[a-f0-9]{64}" maxLength={64} value={f.evidenceHash} onChange={e=>patch(n,{evidenceHash:e.target.value})}/></label>
 </div></div>)}
 <div><button className="secondary" type="button" disabled={findings.length>=20} onClick={()=>{F(v=>[...v,blank()]);C(false)}}><Plus size={16}/> Add finding</button></div>
 </fieldset><label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirm} disabled={busy} onChange={e=>C(e.target.checked)}/>Confirm synthetic visit and declared evidence metadata. Findings will be immutable.</label><button type="submit" className="primary" disabled={busy||!confirm}>Save inspection draft</button></form></Panel>;
}
