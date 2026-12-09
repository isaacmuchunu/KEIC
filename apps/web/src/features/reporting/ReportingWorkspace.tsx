import {RegisterSummary} from '../../components/RegisterSummary';
import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {reportingRepository} from '../../lib/api/reporting';
import {dateTime,human} from '../../lib/format';
import {ReportComposer} from './ReportComposer';
import {ReportDetailView} from './ReportDetailView';
import type {Query} from '../../types';
export function ReportingWorkspace({assignmentId,q,token,onLogout}:{assignmentId:string;q:Query;token:string;onLogout:()=>void}){
 const repo=reportingRepository(token,assignmentId,q),resource=useScopedResource(JSON.stringify([assignmentId,q.rootId,q.periodId,q.domain,q.purpose,token]),!!q.periodId,async signal=>{const r=await repo.list(signal);if(!r.synthetic)throw Error();return r},onLogout),mutation=useConfirmedMutation(onLogout);
 const [id,I]=useState(''),[create,C]=useState(false),[search,S]=useState('');
 if(id)return <div className="flex flex-col gap-4"><div><button className="secondary" onClick={()=>{I('');resource.reload()}}>Return to report register</button></div><ReportDetailView key={id} id={id} repo={repo} q={q} onLogout={onLogout} onOpen={I}/></div>;
 const d=resource.data;if(!d)return q.periodId?<ResourceState error={resource.error} onRetry={resource.reload}/>:<div className="empty">Select an academic period.</div>;
 const rows=d.items.filter(r=>[r.title,r.metric,r.state].join(' ').toLowerCase().includes(search.toLowerCase()));
 return <div className="flex flex-col gap-4"><RegisterSummary label="Report lifecycle summary" bounded={d.truncated} items={[{label:'Visible report revisions',value:d.items.length},{label:'Draft revisions',value:d.items.filter(r=>r.state==='DRAFT').length},{label:'Approved revisions',value:d.items.filter(r=>r.state==='APPROVED').length},{label:'Published revisions',value:d.items.filter(r=>r.state==='PUBLISHED').length}]}/>{mutation.error&&<p role="alert" className="notice">{mutation.error}</p>}
 {d.canCreate&&<div><button className="secondary" disabled={mutation.busy} onClick={()=>C(!create)}>{create?'Cancel report':'Create report'}</button></div>}
 {create&&d.canCreate&&<ReportComposer q={q} busy={mutation.busy} onCreate={input=>void mutation.execute(async()=>{const r=await repo.create(input);if(!r.synthetic||r.state!=='DRAFT'||r.version!==0)throw Error();return r},r=>{C(false);I(r.id)},resource.reload)}/>}
 <Panel title="Versioned report register" description="Current authorised scope and reporting period · immutable report revisions" actions={<input className="search" aria-label="Search reports" placeholder="Search reports" value={search} onChange={e=>S(e.target.value)}/>}>
 <div className="table-scroll"><table><thead><tr><th>Title</th><th>Template</th><th>Revision</th><th>Publication</th><th>State</th><th>Created (EAT)</th><th>Action</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.title}<div className="text-xs text-keic-muted">{human(r.metric)}</div></td><td>{human(r.template)}</td><td>{r.revision}</td><td>{r.publicationVersion}</td><td>{human(r.state)}</td><td>{dateTime(r.createdAt)}</td><td><button className="text-button" aria-label={'Open '+r.title} onClick={()=>I(r.id)}>Open</button></td></tr>)}</tbody></table></div>{!rows.length&&<p className="p-4 text-sm text-keic-muted">No matching saved reports.</p>}{d.truncated&&<p className="p-4 text-xs text-keic-muted">Latest 100 revisions in this scope.</p>}
 </Panel></div>
}
