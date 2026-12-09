import {Trash2} from 'lucide-react';
import {AllocationEditor} from './AllocationEditor';
import {NumberField} from './NumberField';
import type {Alternative,Baseline} from './types';
export function AlternativeEditor({value:v,index,baseline:b,onChange,onRemove}:{value:Alternative;index:number;baseline:Baseline;onChange:(p:Partial<Alternative>)=>void;onRemove?:()=>void}){
 return <section className="rounded-keic border border-keic-border"><div className="flex items-center justify-between border-b border-keic-border bg-keic-canvas px-4 py-2"><strong className="text-sm">Alternative {index+1}</strong>{onRemove&&<button type="button" className="text-button" aria-label={'Remove alternative '+(index+1)} onClick={onRemove}><Trash2 size={15}/></button>}</div><div className="flex flex-col gap-4 p-4"><div className="grid gap-3 sm:grid-cols-2"><label className="field">Alternative name<input required minLength={3} maxLength={100} value={v.name} onChange={e=>onChange({name:e.target.value})}/></label><NumberField label="Assumed demand change (%)" min={-50} max={100} step={0.01} value={v.growthBps/100} onChange={n=>onChange({growthBps:Math.round(n*100)})}/>
 {b.mode!=='ENROLMENT'&&<NumberField label="Cost per added unit (KES)" min={0} max={10000000} value={v.unitCostKes} onChange={unitCostKes=>onChange({unitCostKes})}/>}
 {b.mode==='STAFFING'&&<NumberField label="Cost per transferred teacher (KES)" min={0} max={10000000} value={v.transferCostKes} onChange={transferCostKes=>onChange({transferCostKes})}/>}</div>
 {b.mode!=='ENROLMENT'&&<AllocationEditor value={v} baseline={b} onChange={onChange}/>}</div></section>
}
