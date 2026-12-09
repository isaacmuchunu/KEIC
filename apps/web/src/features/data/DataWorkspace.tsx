import {RegisterSummary} from '../../components/RegisterSummary';
import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {dataRepository} from '../../lib/api/data';
import {human,dateTime} from '../../lib/format';
import {SchoolMasterPreviewPanel} from './SchoolMasterPreviewPanel';
import {SpreadsheetForm} from './SpreadsheetForm';
import {ImportForm} from './ImportForm';
import {BatchDetailView} from './BatchDetailView';
import type {DataQuery,SchoolMasterPreview} from './types';
export function DataWorkspace({assignmentId,q,token,onLogout}:{assignmentId:string;q:DataQuery;token:string;onLogout:()=>void}){
 const repo=dataRepository(token,assignmentId,q),[selected,S]=useState<string|null>(null),[create,C]=useState<'CSV'|'FILE'|'MASTER'|null>(null),[preview,P]=useState<SchoolMasterPreview|null>(null),[search,F]=useState('');
 const resource=useScopedResource(JSON.stringify([assignmentId,q,token]),!!q.periodId,async signal=>{const r=await repo.list(signal);if(!r.synthetic)throw Error();return r},onLogout);
 const mutation=useConfirmedMutation(onLogout);
 if(!q.periodId)return <div className="empty">Select a reporting period.</div>;
 if(selected)return <div className="flex flex-col gap-4"><div><button className="secondary" onClick={()=>{S(null);resource.reload()}}>Back to data register</button></div><BatchDetailView key={selected} id={selected} repo={repo} onLogout={onLogout}/></div>;
 const d=resource.data;if(!d)return <ResourceState error={resource.error} onRetry={resource.reload}/>;
 const canMaster=d.sources.some(s=>s.enabled&&s.canSubmit!==false&&s.contracts.some(c=>c.schoolMaster));
 const rows=d.items.filter(b=>[b.source.name,b.state,b.id].join(' ').toLowerCase().includes(search.toLowerCase()));
 return <div className="flex flex-col gap-4">
  <RegisterSummary label="Data intake summary" bounded={d.truncated} items={[{label:'Received batches',value:d.items.length},{label:'Awaiting validation',value:d.items.filter(b=>b.state==='RECEIVED').length},{label:'Review required',value:d.items.filter(b=>b.state==='REVIEW_REQUIRED').length},{label:'Enabled source channels',value:d.sources.filter(s=>s.enabled).length}]}/>
  {mutation.error&&<p role="alert" className="notice">{mutation.error} Review the register before retrying.</p>}
  {d.canCreate&&<div><button className="secondary" onClick={()=>C(create==='CSV'?null:'CSV')} disabled={mutation.busy}>{create==='CSV'?'Close import form':'Receive CSV batch'}</button><button className="secondary ml-2" onClick={()=>C(create==='FILE'?null:'FILE')} disabled={mutation.busy}>{create==='FILE'?'Close spreadsheet form':'Upload Excel or CSV'}</button>{canMaster&&<button className="secondary ml-2" disabled={mutation.busy} onClick={()=>{P(null);C(create==='MASTER'?null:'MASTER')}}>{create==='MASTER'?'Close master preview':'Reconcile school master'}</button>}</div>}
  {create==='FILE'&&d.canCreate&&<SpreadsheetForm data={d} busy={mutation.busy} onCreate={input=>void mutation.execute(()=>repo.file(input),r=>{C(null);S(r.id)},resource.reload)}/>}
  {create==='MASTER'&&canMaster&&<><SpreadsheetForm key="master" master data={d} busy={mutation.busy} onCreate={input=>{P(null);void mutation.execute(async()=>{const r=await repo.masterPreview(input);if(!r.synthetic||r.registryChanged!==false)throw Error();return r},P)}}/>{preview&&<SchoolMasterPreviewPanel result={preview}/>}</>}
  {create==='CSV'&&d.canCreate&&<ImportForm data={d} periodId={q.periodId} busy={mutation.busy} onCreate={input=>void mutation.execute(()=>repo.create(input),r=>{C(null);S(r.id)},()=>{if(!selected)resource.reload()})}/>}
  <Panel title="Data batch register" description="Only batches fully contained in this authorised scope and reporting period." actions={<input className="search" placeholder="Search batches" aria-label="Search batches" value={search} onChange={e=>F(e.target.value)}/>}>
   <div className="table-scroll"><table><thead><tr><th>Source</th><th>Received</th><th>Rows</th><th>State</th><th>Action</th></tr></thead><tbody>{rows.map(b=><tr key={b.id}><td>{b.source.name}</td><td>{dateTime(b.createdAt)}</td><td>{b.rows}</td><td>{human(b.state)}</td><td><button className="text-button" onClick={()=>S(b.id)} aria-label={'Open batch '+b.id}>Open</button></td></tr>)}</tbody></table></div>{!rows.length&&<p className="p-4 text-sm text-keic-muted">No matching batches.</p>}{d.truncated&&<p className="p-4 text-xs text-keic-muted">Bounded candidate scan; older matching records may not appear.</p>}
  </Panel>
  <Panel title="Source contracts" description="Approved active synthetic contracts; disabled sources cannot receive data."><div className="table-scroll"><table><thead><tr><th>Source</th><th>Status</th><th>Submission channel</th><th>Refresh hours</th><th>Approved versions</th></tr></thead><tbody>{d.sources.map(s=><tr key={s.id}><td>{s.name} · {s.code}</td><td>{s.enabled?'Enabled':'Disabled'}</td><td>{human(s.intakeChannel??'LEGACY_SYNTHETIC')}{s.canSubmit===false?' · read only':''}</td><td>{s.refreshHours??'—'}</td><td>{s.contracts.map(c=>c.version).join(', ')||'None'}</td></tr>)}</tbody></table></div></Panel>
 </div>
}
