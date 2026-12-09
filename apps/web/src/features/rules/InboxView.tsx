import {useState} from 'react';
import {RegisterSummary} from '../../components/RegisterSummary';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {ruleRepository} from '../../lib/api/rules';
import {dateTime} from '../../lib/format';
import type {DataQuery} from '../data/types';
export function InboxView({assignmentId,q,token,onLogout}:{assignmentId:string;q:DataQuery;token:string;onLogout:()=>void}){
 const repo=ruleRepository(token,assignmentId,q),resource=useScopedResource(JSON.stringify([assignmentId,q,token]),!!q.periodId,async signal=>{const r=await repo.inbox(signal);if(!r.synthetic)throw Error();return r},onLogout),mutation=useConfirmedMutation(onLogout);
 const [unreadOnly,setUnreadOnly]=useState(false);
 const d=resource.data;if(!d)return q.periodId?<ResourceState error={resource.error} onRetry={resource.reload}/>:<div className="empty">Select reporting period.</div>;
 const visible=d.items.filter(i=>!unreadOnly||!i.readAt);
 return <div className="flex flex-col gap-4"><RegisterSummary label="Notification summary" bounded={d.truncated} items={[{label:'Visible notifications',value:d.items.length},{label:'Unread notifications',value:d.items.filter(i=>!i.readAt).length}]}/>{mutation.error&&<p role="alert" className="notice">{mutation.error}</p>}<Panel title="Assignment notifications" description="Your in-app risk assignments across reporting periods for this institution." actions={<label className="small"><input type="checkbox" checked={unreadOnly} onChange={e=>setUnreadOnly(e.target.checked)}/> Unread only</label>}><div className="divide-y divide-keic-border">{visible.map(i=><article key={i.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><strong className="text-sm text-keic-navy">Risk case assigned</strong><p className="break-all text-xs text-keic-muted">Case {i.safePayload.caseId} · {dateTime(i.createdAt)} EAT</p></div>{i.readAt?<span className="text-xs text-keic-muted">Read</span>:<button className="secondary" disabled={mutation.busy} onClick={()=>void mutation.execute(async()=>{const r=await repo.mark(i.id);if(r.id!==i.id||!r.read||!r.synthetic)throw Error();return r},()=>{},resource.reload)}>Mark read</button>}</article>)}</div>{!visible.length&&<p className="p-4 text-sm text-keic-muted">No matching notifications.</p>}{d.truncated&&<p className="p-4 text-xs text-keic-muted">Latest 100 notifications only.</p>}</Panel></div>
}
