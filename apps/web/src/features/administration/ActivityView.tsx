import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {administrationRepository} from '../../lib/api/administration';
import {dateTime} from '../../lib/format';
import type {DataQuery} from '../data/types';
export function ActivityView({assignmentId,q,token,onLogout}:{assignmentId:string;q:DataQuery;token:string;onLogout:()=>void}){
 const resource=useScopedResource(JSON.stringify([assignmentId,q,token]),!!q.periodId,async signal=>{const r=await administrationRepository(token,assignmentId,q).activity(signal);if(!r.synthetic||r.scope!=='PERSONAL_ASSIGNMENT_ACTIVITY_ONLY')throw Error();return r},onLogout);
 const d=resource.data;if(!d)return q.periodId?<ResourceState error={resource.error} onRetry={resource.reload}/>:<div className="empty">Select reporting period.</div>;
 return <Panel title="My workspace activity" description="Only your assignment-tagged workspace audit events. This is not the organisation-wide audit log."><div className="table-scroll"><table><thead><tr><th>Action</th><th>Recorded (EAT)</th></tr></thead><tbody>{d.items.map(i=><tr key={i.id}><td>{i.action}</td><td>{dateTime(i.createdAt)}</td></tr>)}</tbody></table></div>{!d.items.length&&<p className="p-4 text-sm text-keic-muted">No recorded workspace activity.</p>}{d.truncated&&<p className="p-4 text-xs text-keic-muted">Latest 100 entries.</p>}</Panel>;
}
