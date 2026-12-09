import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {date,human,money} from '../../lib/format';
import type {InterventionRegister as Register} from './types';
export function InterventionRegister({data,onOpen,onDraft}:{data:Register;onOpen:(id:string)=>void;onDraft:(caseId:string)=>void}){
 const [search,setSearch]=useState(''),[caseId,setCaseId]=useState('');
 const rows=data.items.filter(i=>[i.title,i.institution.name,i.state].join(' ').toLowerCase().includes(search.toLowerCase()));
 return <div className="mt-4 flex flex-col gap-4">
  {!data.readOnly&&data.eligibleCases.length>0&&<Panel title="Prepare an intervention" description="Select a verified risk case to retrieve advisory recommendations.">
   <div className="flex flex-wrap items-end gap-3 p-4"><label className="field flex-1 min-w-48">Verified risk case<select aria-label="Verified risk case" value={caseId} onChange={e=>setCaseId(e.target.value)}><option value="">Select case</option>{data.eligibleCases.map(c=><option value={c.id} key={c.id}>{c.rule}</option>)}</select></label>
    <button className="primary" disabled={!caseId} onClick={()=>onDraft(caseId)}>Prepare proposal</button></div>
  </Panel>}
  <Panel title="Intervention register" description={data.readOnly?'Read-only geographic oversight · current workflow state':'Proposals and decisions for the selected reporting period'} actions={<input className="search" aria-label="Search interventions" placeholder="Search interventions" value={search} onChange={e=>setSearch(e.target.value)}/>}>
   <div className="table-scroll"><table><thead><tr><th>Proposal</th><th>Institution</th><th>State</th><th>Estimated cost</th><th>Deadline</th><th>Action</th></tr></thead>
    <tbody>{rows.map(i=><tr key={i.id}><td>{i.title}<div className="text-xs text-keic-muted">Revision {i.revision}</div></td><td>{i.institution.name}</td><td>{human(i.state)}</td><td>{i.estimatedCost===null?'—':money(i.estimatedCost)}</td><td>{date(i.deadline)}</td><td><button className="text-button" onClick={()=>onOpen(i.id)} aria-label={'Open '+i.title}>Open</button></td></tr>)}</tbody></table></div>
   {!rows.length&&<p className="p-6 text-center text-sm text-keic-muted">No matching interventions.</p>}
   <p className="px-4 py-3 text-xs text-keic-muted">{rows.length} of {data.items.length} returned records. {data.truncated?'Register or case selector limited to 100 records.':''}</p>
  </Panel>
 </div>;
}
