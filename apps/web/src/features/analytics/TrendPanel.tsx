import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {workspaceRepository} from '../../lib/api/workspace';
import {human} from '../../lib/format';
import type {Period,Query,Stats} from '../../types';
export function TrendPanel({assignmentId,q,token,periods,onLogout}:{assignmentId:string;q:Query;token:string;periods:Period[];onLogout:()=>void}){
 const [enabled,E]=useState(false);const list=periods.filter(p=>p.startsAt<=(periods.find(x=>x.id===q.periodId)?.startsAt??'')).sort((a,b)=>b.startsAt.localeCompare(a.startsAt)).slice(0,4).reverse();
 const resource=useScopedResource(JSON.stringify([assignmentId,q,token]),enabled&&list.length>0,async signal=>{
  const points:{period:string;statistics:Stats}[]=[];for(const p of list){const r=await workspaceRepository(token).report(assignmentId,{...q,periodId:p.id,geometryMode:'NONE'},signal);if(r.root.id!==q.rootId||!r.synthetic)throw Error();points.push({period:p.code,statistics:r.total});}return points;
 },onLogout);
 return <Panel title="Reporting-period comparison" description="Same indicator, dimensions and publication. Observed values only; matched cohorts are not certified." actions={<button className="secondary" onClick={()=>E(!enabled)}>{enabled?'Hide comparison':'Load comparison'}</button>}>
 {!enabled?<p className="p-4 text-sm text-keic-muted">Load up to four authorised periods on demand. No background trend requests.</p>:!resource.data?<ResourceState error={resource.error} onRetry={resource.reload}/>:<div className="table-scroll"><table><thead><tr><th>Period</th><th>Observed value</th><th>Unit</th><th>Reporting / expected</th><th>State</th></tr></thead><tbody>{resource.data.map(p=><tr key={p.period}><td>{p.period}</td><td className="tabular-nums">{p.statistics.value??'—'}</td><td>{p.statistics.unit}</td><td>{p.statistics.reportingInstitutions} / {p.statistics.expectedInstitutions}</td><td>{human(p.statistics.status)}</td></tr>)}</tbody></table></div>}
 </Panel>;
}
