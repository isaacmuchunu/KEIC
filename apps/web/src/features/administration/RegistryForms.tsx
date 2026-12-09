import {educationLevels,levelLabels} from '../../lib/education-levels';
import {useState,type FormEvent} from 'react';
import {Panel} from '../../components/Panel';
import type {Administration} from './types';
export function SchoolForm({data,busy,onCreate}:{data:Administration;busy:boolean;onCreate:(d:{jurisdictionId:string;code:string;name:string;levels:string[]})=>void}){
 const [jurisdictionId,J]=useState(''),[code,C]=useState(''),[name,N]=useState(''),[levels,L]=useState<string[]>([]),[confirm,F]=useState(false);
 function submit(e:FormEvent){e.preventDefault();if(!busy&&confirm&&levels.length&&jurisdictionId)onCreate({jurisdictionId,code,name:name.trim(),levels});}
 return <Panel title="Register synthetic institution"><form className="flex flex-col gap-3 p-4" onSubmit={submit}><fieldset disabled={busy} onChange={()=>F(false)} className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-2">
 <label className="field">Education sub-county<select required value={jurisdictionId} onChange={e=>J(e.target.value)}><option value="">Select authorised sub-county</option>{data.jurisdictions.filter(j=>j.tier==='SUBCOUNTY').map(j=><option key={j.id} value={j.id}>{j.name}</option>)}</select></label>
 <label className="field">Institution code<input required pattern="DEMO-[A-Z0-9\-]{1,50}" value={code} onChange={e=>C(e.target.value.toUpperCase())} placeholder="DEMO-…"/></label>
 <label className="field sm:col-span-2">Institution name<input required maxLength={120} value={name} onChange={e=>N(e.target.value)}/></label>
 <div className="flex flex-wrap gap-4 sm:col-span-2">{educationLevels.map(l=><label className="flex items-center gap-2 text-xs" key={l}><input type="checkbox" checked={levels.includes(l)} onChange={e=>L(v=>e.target.checked?[...v,l]:v.filter(x=>x!==l))}/>{levelLabels[l]}</label>)}</div>
 </fieldset><label className="flex gap-2 text-xs"><input type="checkbox" checked={confirm} onChange={e=>F(e.target.checked)} disabled={busy}/>Confirm creation of synthetic institution.</label><button type="submit" className="primary" disabled={busy||!confirm||!levels.length||!jurisdictionId}>Create institution</button></form></Panel>
}
export function SourceForm({busy,onCreate}:{busy:boolean;onCreate:(d:{code:string;name:string;refreshHours:number})=>void}){
 const [code,C]=useState(''),[name,N]=useState(''),[hours,H]=useState('24'),[confirm,F]=useState(false);
 return <Panel title="Register draft source" description="New sources remain disabled until separate contract approval and enablement."><form onSubmit={e=>{e.preventDefault();if(confirm&&!busy)onCreate({code,name:name.trim(),refreshHours:Number(hours)})}} className="flex flex-col gap-3 p-4"><fieldset disabled={busy} onChange={()=>F(false)} className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-2"><label className="field">Source code<input pattern="DEMO-[A-Z0-9\-]{1,50}" required value={code} onChange={e=>C(e.target.value.toUpperCase())}/></label><label className="field">Source name<input required maxLength={100} value={name} onChange={e=>N(e.target.value)}/></label><label className="field">Refresh expectation (hours)<input required type="number" min={1} max={8760} value={hours} onChange={e=>H(e.target.value)}/></label></fieldset><label className="flex gap-2 text-xs"><input type="checkbox" checked={confirm} disabled={busy} onChange={e=>F(e.target.checked)}/>Confirm disabled synthetic source registration.</label><button className="primary" disabled={busy||!confirm} type="submit">Register source</button></form></Panel>
}
