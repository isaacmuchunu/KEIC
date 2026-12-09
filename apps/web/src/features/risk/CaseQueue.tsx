import {ChevronRight,Search} from 'lucide-react';
import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {Kpis} from '../../components/Kpis';
import {date,human} from '../../lib/format';
import type {Priority} from '../../types';
export function CaseQueue({data,onOpen}:{data:Priority;onOpen:(id:string)=>void}){
 const [search,setSearch]=useState('');
 const [severity,setSeverity]=useState('');
 const rows=data.items.filter(i=>(!severity||i.severity===severity)&&[i.institution?.name,i.rule,i.state].join(' ').toLowerCase().includes(search.toLowerCase()));
 return <>
  <Kpis items={[['Active cases',data.activeCount,'Current case state'],['Overdue reviews',data.overdueCount,'Assigned deadline exceeded']]}/>
  <Panel title="Priority review queue" description="Approved deterministic rules · human verification required">
   <div className="flex flex-wrap items-center gap-3 border-b border-keic-border p-4">
    <label className="flex min-w-0 flex-1 items-center gap-2 text-keic-muted"><Search size={17}/><input className="search" aria-label="Search cases" placeholder="Search school or condition" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <label className="field"><span className="text-xs">Severity</span><select aria-label="Filter severity" value={severity} onChange={e=>setSeverity(e.target.value)}><option value="">All severities</option>{['CRITICAL','HIGH','MEDIUM','LOW'].map(s=><option key={s} value={s}>{human(s)}</option>)}</select></label>
   </div>
   <div className="table-scroll"><table>
    <thead><tr><th>Institution</th><th>Condition</th><th>Severity</th><th>State</th><th>Review due</th><th>Action</th></tr></thead>
    <tbody>{rows.map(i=><tr key={i.id}>
     <td>{i.institution?.name??'—'}</td><td>{i.rule}</td>
     <td><span className={'severity '+i.severity.toLowerCase()}>{human(i.severity)}</span></td>
     <td>{human(i.state)}</td><td>{date(i.reviewDueAt)}{i.overdue?' · Overdue':''}</td>
     <td><button className="text-button" onClick={()=>onOpen(i.id)} aria-label={'Investigate '+i.rule+' at '+(i.institution?.name??'institution')}>Investigate <ChevronRight size={14}/></button></td>
    </tr>)}</tbody>
   </table></div>
   {!rows.length&&<div className="empty">No matching active cases in this scope.</div>}
   <p className="px-4 py-3 text-xs text-keic-muted">{rows.length} of {data.items.length} returned records. {data.truncated?'Queue limited to the first 100 records.':''} Live case state, not historical publication state.</p>
  </Panel>
 </>;
}
