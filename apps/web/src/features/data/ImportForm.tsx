import {useState,useRef,type FormEvent} from 'react';
import {Panel} from '../../components/Panel';
import type {BatchInput,DataRegister} from './types';
const header='institutionId,periodId,kind,observedAt,payload';
export function ImportForm({data,periodId,busy,onCreate}:{data:DataRegister;periodId:string;busy:boolean;onCreate:(d:BatchInput)=>void}){
 const [source,S]=useState(''),[contract,C]=useState(''),[csv,V]=useState(''),[confirmed,F]=useState(false),[error,E]=useState('');
 const key=useRef(crypto.randomUUID());const fileRead=useRef(0);
 const selected=data.sources.find(s=>s.id===source&&s.enabled&&s.canSubmit!==false&&!s.identifierScheme),current=selected?.contracts.find(c=>c.id===contract);
 const change=()=>{key.current=crypto.randomUUID();F(false)};
 async function file(f:File|undefined){const generation=++fileRead.current;E('');if(!f)return;if(f.size>180000){E('CSV exceeds 180 KB.');return;}try{const content=await f.text();if(generation===fileRead.current){V(content);change()}}catch{E('Could not read file.')}}
 function submit(e:FormEvent){e.preventDefault();if(!busy&&current&&confirmed&&csv.length<=180000&&csv.replace(/^\uFEFF/,'').split(/\r?\n/)[0]===header)onCreate({sourceId:source,contractId:contract,idempotencyKey:key.current,csv});}
 return <Panel title="Receive synthetic data" description="CSV envelope · 500 rows maximum · server validation and quarantine">
 <form className="flex flex-col gap-4 p-4" onSubmit={submit}><fieldset disabled={busy} className="m-0 flex flex-col gap-3 border-0 p-0">
  <div className="grid gap-3 sm:grid-cols-2"><label className="field">Source<select aria-label="Import source" value={source} onChange={e=>{S(e.target.value);C('');change()}} required><option value="">Select enabled source</option>{data.sources.filter(s=>s.enabled&&s.canSubmit!==false&&!s.identifierScheme).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <label className="field">Contract<select aria-label="Source contract" value={contract} onChange={e=>{C(e.target.value);change()}} required><option value="">Select approved contract</option>{selected?.contracts.map(c=><option key={c.id} value={c.id}>Version {c.version}</option>)}</select></label></div>
  <div className="rounded-keic border border-keic-border bg-keic-canvas p-3 text-xs"><p>Required header: <code className="break-all">{header}</code></p><p className="mt-2">Reporting period ID: <code className="break-all">{periodId}</code></p><p>Allowed kinds: {current?.kinds.join(', ')||'Select contract'}</p><details className="mt-2"><summary>Authorised institution identifiers ({data.institutions.length})</summary><ul className="max-h-40 overflow-auto pl-4">{data.institutions.map(s=><li key={s.id}>{s.name} · <code className="break-all">{s.id}</code></li>)}</ul></details></div>
  <label className="field">Choose CSV file<input type="file" accept=".csv,text/csv" onChange={e=>void file(e.target.files?.[0])}/></label>
  <label className="flex flex-col gap-1 text-xs font-semibold">CSV content<textarea className="min-h-40 rounded-keic border border-keic-border p-2 font-mono text-xs font-normal" value={csv} onChange={e=>{fileRead.current++;V(e.target.value);change()}} maxLength={180000} required spellCheck={false}/></label>
  <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmed} onChange={e=>F(e.target.checked)}/>I confirm this is synthetic aggregate data, not personal or operational records.</label>
 </fieldset>{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
 <button className="primary" disabled={busy||!current||!confirmed||!csv} type="submit">{busy?'Receiving…':'Receive batch'}</button>
 </form></Panel>
}
