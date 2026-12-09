import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {modelRepository} from '../../lib/api/models';
import {human,dateTime} from '../../lib/format';
import type {Query} from '../../types';
import {MonitoringPanel} from './MonitoringPanel';
import {ModelDetailView} from './ModelDetailView';
export function ModelWorkspace({assignmentId,q,token,onLogout}:{assignmentId:string;q:Query;token:string;onLogout:()=>void}){
 const repo=modelRepository(token,assignmentId,q),resource=useScopedResource(JSON.stringify([assignmentId,q.rootId,q.periodId,q.domain,q.purpose,token]),!!q.periodId,async signal=>{const r=await repo.list(signal);if(!r.synthetic)throw Error();return r},onLogout);
 const [id,I]=useState(''),[search,S]=useState('');
 if(id)return <div className="flex flex-col gap-4"><div><button className="secondary" onClick={()=>{I('');resource.reload()}}>Return to model register</button></div><ModelDetailView key={id} id={id} repo={repo} onLogout={onLogout}/></div>;
 const d=resource.data;if(!d)return q.periodId?<ResourceState error={resource.error} onRetry={resource.reload}/>:<div className="empty">Select an academic period.</div>;
 const rows=d.items.filter(r=>[r.title,r.policyVersion,r.state,r.measure].join(' ').toLowerCase().includes(search.toLowerCase()));
 return <div className="flex flex-col gap-4"><Panel title="Model evaluation register" description="Scoped forecast evidence · independent review and suspension" actions={<input className="search" aria-label="Search evaluations" placeholder="Search evaluations" value={search} onChange={e=>S(e.target.value)}/>}><p className="p-4 text-sm text-keic-muted">{d.canCreate?'Register new evidence from the Forecasting workspace. ':''}No production model is activated by approval.</p><div className="table-scroll"><table><thead><tr><th>Evaluation</th><th>Policy</th><th>Measure</th><th>Publication</th><th>State</th><th>Created (EAT)</th><th>Action</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.title}</td><td>{r.policyVersion}</td><td>{human(r.measure)}</td><td>{r.publicationVersion}</td><td>{human(r.state)}</td><td>{dateTime(r.createdAt)}</td><td><button className="text-button" aria-label={'Open '+r.title} onClick={()=>I(r.id)}>Open</button></td></tr>)}</tbody></table></div>{!rows.length&&<p className="p-4 text-sm text-keic-muted">No matching evaluations.</p>}{d.truncated&&<p className="p-4 text-xs text-keic-muted">Latest 100 records only.</p>}</Panel>{d.canMonitor&&<MonitoringPanel items={d.items} repo={repo} onLogout={onLogout}/>}</div>
}
