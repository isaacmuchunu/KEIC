import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {qaRepository} from '../../lib/api/qa';
import {dateTime,human} from '../../lib/format';
import type {DataQuery} from '../data/types';
import {VisitForm} from './VisitForm';
import {VisitDetailView} from './VisitDetailView';
export function QaWorkspace({assignmentId,q,token,onLogout}:{assignmentId:string;q:DataQuery;token:string;onLogout:()=>void}){
 const repo=qaRepository(token,assignmentId,q),resource=useScopedResource(JSON.stringify([assignmentId,q,token]),!!q.periodId,async signal=>{const r=await repo.list(signal);if(!r.synthetic)throw Error();return r},onLogout),mutation=useConfirmedMutation(onLogout);
 const [id,I]=useState(''),[create,C]=useState(false),[search,S]=useState('');
 if(id)return <div className="flex flex-col gap-4"><div><button className="secondary" onClick={()=>{I('');resource.reload()}}>Return to inspection register</button></div><VisitDetailView key={id} id={id} repo={repo} onLogout={onLogout}/></div>;
 const d=resource.data;if(!d)return q.periodId?<ResourceState error={resource.error} onRetry={resource.reload}/>:<div className="empty">Select an academic period.</div>;
 const school=(id:string)=>d.institutions.find(i=>i.id===id)?.name??'Institution';
 const rows=d.items.filter(v=>[v.title,v.state,school(v.institutionId)].join(' ').toLowerCase().includes(search.toLowerCase()));
 return <div className="flex flex-col gap-4">
 {mutation.error&&<p role="alert" className="notice">{mutation.error}</p>}
 <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Visits',d.items.length],['Open',d.items.filter(x=>x.state!=='CLOSED').length],['Awaiting verification',d.items.filter(x=>x.state==='AWAITING_VERIFICATION').length],['Closed',d.items.filter(x=>x.state==='CLOSED').length]].map(([label,v])=><div className="kpi" key={label}><span>{label}</span><strong>{v}</strong><small>Loaded register</small></div>)}</div>
 {d.canCreate&&<div><button className="secondary" disabled={mutation.busy} onClick={()=>C(!create)}>{create?'Cancel inspection draft':'Record inspection'}</button></div>}
 {create&&d.canCreate&&<VisitForm data={d} busy={mutation.busy} onCreate={input=>void mutation.execute(async()=>{const r=await repo.create(input);if(!r.synthetic||r.state!=='DRAFT'||r.version!==0)throw Error();return r},r=>{C(false);I(r.id)},resource.reload)}/>}
 <Panel title="School inspection register" description="Only visits in this selected assignment, domain and academic period." actions={<input className="search" aria-label="Search inspections" placeholder="Search visits" value={search} onChange={e=>S(e.target.value)}/>}>
 <div className="table-scroll"><table><thead><tr><th>Institution</th><th>Visit</th><th>Visit date (EAT)</th><th>Findings</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.map(v=><tr key={v.id}><td>{school(v.institutionId)}</td><td>{v.title}</td><td>{dateTime(v.visitedAt)}</td><td>{v._count.findings}</td><td>{human(v.state)}</td><td><button className="text-button" aria-label={'Open '+v.title} onClick={()=>I(v.id)}>Open</button></td></tr>)}</tbody></table></div>{!rows.length&&<p className="p-4 text-sm text-keic-muted">No matching inspection visits.</p>}{d.truncated&&<p className="p-4 text-xs text-keic-muted">Latest 100 visits only; counts describe the loaded register.</p>}
 </Panel></div>;
}
