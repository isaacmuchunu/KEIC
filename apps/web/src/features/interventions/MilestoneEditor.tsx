import {Plus,Trash2} from 'lucide-react';
type Milestone={title:string;dueAt:string};
export function MilestoneEditor({items,onChange,busy}:{items:Milestone[];onChange:(items:Milestone[])=>void;busy:boolean}){
 const update=(i:number,patch:Partial<Milestone>)=>onChange(items.map((m,n)=>n===i?{...m,...patch}:m));
 return <fieldset className="m-0 min-w-0 rounded-keic border border-keic-border p-3">
  <legend className="px-1 text-sm font-semibold text-keic-navy">Implementation milestones</legend>
  <div className="flex flex-col gap-3">{items.map((m,i)=><div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" key={i}>
   <label className="field">Milestone {i+1}<input value={m.title} onChange={e=>update(i,{title:e.target.value})} required minLength={3} maxLength={150} disabled={busy}/></label>
   <label className="field">Due date (EAT)<input type="datetime-local" value={m.dueAt} onChange={e=>update(i,{dueAt:e.target.value})} required disabled={busy}/></label>
   <button className="secondary" type="button" disabled={busy||items.length===1} aria-label={'Remove milestone '+(i+1)} onClick={()=>onChange(items.filter((_,n)=>n!==i))}><Trash2 size={15}/></button>
  </div>)}</div>
  <button className="secondary mt-3" type="button" disabled={busy||items.length>=20} onClick={()=>onChange([...items,{title:'',dueAt:''}])}><Plus size={15}/> Add milestone</button>
 </fieldset>;
}
