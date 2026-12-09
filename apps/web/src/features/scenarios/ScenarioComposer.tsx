import {useRef,useState,type FormEvent} from 'react';
import {Plus} from 'lucide-react';
import {Panel} from '../../components/Panel';
import {NumberField} from './NumberField';
import {AlternativeEditor} from './AlternativeEditor';
import {number} from './format';
import type {Alternative,Assumptions,BaselineResponse,ScenarioCreate} from './types';
const blank=(n:number):Alternative=>({name:'Alternative '+n,growthBps:0,unitCostKes:0,transferCostKes:0,additions:[],transfers:[]});
export function ScenarioComposer({data,busy,onCreate}:{data:BaselineResponse;busy:boolean;onCreate:(input:ScenarioCreate)=>void}){
 const b=data.baseline,[title,T]=useState(''),[assumptions,A]=useState<Assumptions>({budgetKes:0,maxAddedUnits:0,growthStressBps:0,costStressBps:0,alternatives:[blank(1),blank(2)]}),[confirm,C]=useState(false),[error,E]=useState('');
 const request=useRef(crypto.randomUUID());
 const update=(p:Partial<Assumptions>)=>{A(v=>({...v,...p}));request.current=crypto.randomUUID();C(false);E('');};
 const edit=(index:number,p:Partial<Alternative>)=>update({alternatives:assumptions.alternatives.map((x,i)=>i===index?{...x,...p}:x)});
 function submit(e:FormEvent){
  e.preventDefault();if(busy||!confirm)return;
  const options=assumptions.alternatives,names=options.map(x=>x.name.trim().toLowerCase());
  const signatures=options.map(x=>JSON.stringify([x.growthBps,x.additions.length?x.unitCostKes:0,x.transfers.length?x.transferCostKes:0,x.additions.map(v=>[v.institutionId,v.units]).sort(),x.transfers.map(v=>[v.fromId,v.toId,v.units]).sort()]));
  if(new Set(signatures).size!==signatures.length){E('Provide at least two substantively different assumption sets.');return;}
  if(new Set(names).size!==names.length||options.some(x=>x.additions.length&&x.unitCostKes<=0||x.transfers.length&&x.transferCostKes<=0||new Set(x.additions.map(a=>a.institutionId)).size!==x.additions.length||new Set(x.transfers.map(t=>t.fromId+'|'+t.toId)).size!==x.transfers.length||x.transfers.some(t=>t.fromId===t.toId))){E('Use unique alternative names and allocations, distinct donor/recipient institutions and explicit positive unit costs.');return;}
  onCreate({title:title.trim(),baselineDigest:data.baselineDigest,requestId:request.current,assumptions});
 }
 return <Panel title="Create scenario comparison" description="All alternatives use the same frozen publication baseline. Values are assumptions, not forecasts or authorised allocations."><form onSubmit={submit} className="flex flex-col gap-4 p-4">
 <div className="grid grid-cols-2 gap-3 rounded-keic border border-keic-border bg-keic-canvas p-3 sm:grid-cols-4"><div><small>Institutions</small><strong className="block text-xl">{b.schools.length}</strong></div><div><small>Baseline demand</small><strong className="block text-xl">{number(b.schools.reduce((s,x)=>s+x.demand,0))}</strong></div><div><small>Baseline resources</small><strong className="block text-xl">{b.mode==='ENROLMENT'?'—':number(b.schools.reduce((s,x)=>s+(x.resource??0),0))}</strong></div><div><small>Publication</small><strong className="block text-xl">{b.publicationVersion}</strong></div></div>
 <details><summary className="cursor-pointer text-sm font-semibold">Inspect baseline institutions</summary><div className="table-scroll"><table><thead><tr><th>Institution</th><th>Demand / observed count</th><th>Resources</th></tr></thead><tbody>{b.schools.map(s=><tr key={s.id}><td>{s.name}</td><td>{number(s.demand)}</td><td>{number(s.resource)}</td></tr>)}</tbody></table></div></details>
 <fieldset disabled={busy} className="m-0 flex flex-col gap-4 border-0 p-0"><label className="field">Scenario title<input required minLength={5} maxLength={120} value={title} onChange={e=>{T(e.target.value);C(false);request.current=crypto.randomUUID()}}/></label>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
 {b.mode!=='ENROLMENT'&&<><NumberField label="Budget ceiling (KES)" value={assumptions.budgetKes} min={0} max={1000000000000} onChange={budgetKes=>update({budgetKes})}/><NumberField label="Maximum additional units" value={assumptions.maxAddedUnits} min={0} max={1000000} onChange={maxAddedUnits=>update({maxAddedUnits})}/></>}
 <NumberField label="Additional demand stress (percentage points)" value={assumptions.growthStressBps/100} min={0} max={50} step={0.01} onChange={v=>update({growthStressBps:Math.round(v*100)})}/>
 {b.mode!=='ENROLMENT'&&<NumberField label="Unit-cost stress (%)" value={assumptions.costStressBps/100} min={0} max={50} step={0.01} onChange={v=>update({costStressBps:Math.round(v*100)})}/>}
 </div>
 <p className="text-xs text-keic-muted">Stress combines the entered demand shock and cost uplift; demand and costs round upward. No costs are inferred from procurement data.</p>
 {assumptions.alternatives.map((v,i)=><AlternativeEditor key={i} value={v} index={i} baseline={b} onChange={p=>edit(i,p)} onRemove={assumptions.alternatives.length>2?()=>update({alternatives:assumptions.alternatives.filter((_,j)=>i!==j)}):undefined}/>)}
 <div><button type="button" className="secondary" disabled={assumptions.alternatives.length>=5} onClick={()=>update({alternatives:[...assumptions.alternatives,blank(assumptions.alternatives.length+1)]})}><Plus size={15}/> Add alternative</button></div></fieldset>
 <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirm} disabled={busy} onChange={e=>C(e.target.checked)}/>I confirm these synthetic assumptions and request an immutable, advisory comparison.</label>
 {error&&<p role="alert" className="notice">{error}</p>}<button type="submit" className="primary" disabled={busy||!confirm}>{busy?'Evaluating…':'Evaluate and save comparison'}</button>
 </form></Panel>
}
