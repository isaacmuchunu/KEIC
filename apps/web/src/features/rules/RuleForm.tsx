import {useState,type FormEvent} from 'react';
import {Panel} from '../../components/Panel';
import {human} from '../../lib/format';
import type {RuleRegister,RuleVersion,RuleDraft,RuleInput} from './types';
export function RuleForm({data,prior,busy,onSubmit}:{data:RuleRegister;prior?:RuleVersion;busy:boolean;onSubmit:(input:RuleInput,draft?:RuleDraft)=>void}){
 const [definition,D]=useState(''),[name,N]=useState(''),[dimensions,X]=useState('{}'),[operator,O]=useState(prior?.operator??'LT'),[threshold,T]=useState(prior?.threshold??''),[coverage,C]=useState(String(prior?.minimumCoverage??100)),[age,A]=useState(String(prior?.maxAgeHours??24)),[severity,S]=useState(prior?.severity??'MEDIUM'),[confirm,F]=useState(false),[error,E]=useState('');
 const selected=data.definitions.find(d=>d.id===definition);
 function submit(e:FormEvent){e.preventDefault();if(busy||!confirm)return;E('');const input={threshold,operator,minimumCoverage:Number(coverage),maxAgeHours:Number(age),severity};if(prior){onSubmit(input);return;}try{const d=JSON.parse(dimensions);if(!selected||!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!selected.dimensions.includes(k)))throw Error();onSubmit(input,{...input,definitionId:definition,name:name.trim(),dimensions:JSON.stringify(d)});}catch{E('Use a JSON object with only the selected definition’s allowed dimensions.')}}
 return <Panel title={prior?'Draft successor version':'Draft risk rule'} description="Thresholds are synthetic and require independent approval.">
 <form className="flex flex-col gap-4 p-4" onSubmit={submit}><fieldset disabled={busy} className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-2" onChange={()=>F(false)}>
 {!prior&&<><label className="field">Indicator definition<select required value={definition} onChange={e=>{D(e.target.value);X('{}')}}><option value="">Select definition</option>{data.definitions.map(d=><option key={d.id} value={d.id}>{human(d.code)} · {d.unit}</option>)}</select></label><label className="field">Rule name<input required minLength={3} maxLength={150} value={name} onChange={e=>N(e.target.value)}/></label><label className="field sm:col-span-2">Dimension filter (JSON)<input value={dimensions} onChange={e=>X(e.target.value)} required maxLength={2000}/><span className="text-xs text-keic-muted">Allowed: {selected?.dimensions.join(', ')||'Select definition'}. Required dimensions are validated by the backend.</span></label></>}
 <label className="field">Comparator<select value={operator} onChange={e=>O(e.target.value)}>{['LT','LTE','GT','GTE'].map(o=><option key={o}>{o}</option>)}</select></label>
 <label className="field">Threshold<input inputMode="decimal" pattern="[0-9]{1,18}(\.[0-9]{1,6})?" value={threshold} required onChange={e=>T(e.target.value)}/></label>
 <label className="field">Minimum coverage (%)<input type="number" min={1} max={100} required value={coverage} onChange={e=>C(e.target.value)}/></label>
 <label className="field">Maximum observation age (hours)<input type="number" min={1} max={87600} required value={age} onChange={e=>A(e.target.value)}/></label>
 <label className="field">Severity<select value={severity} onChange={e=>S(e.target.value)}>{['LOW','MEDIUM','HIGH','CRITICAL'].map(s=><option key={s}>{s}</option>)}</select></label>
 </fieldset><label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirm} onChange={e=>F(e.target.checked)} disabled={busy}/>I confirm these synthetic parameters for independent review.</label>{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}<button className="primary" type="submit" disabled={busy||!confirm||(!prior&&!selected)}>Save draft</button></form>
 </Panel>
}
