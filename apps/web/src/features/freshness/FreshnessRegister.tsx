import {Kpis} from '../../components/Kpis';
import {human,date} from '../../lib/format';
import type {Freshness} from '../../types';
export function FreshnessRegister({data:p}:{data:Freshness}){
 return <><Kpis items={[['Observed sources',p.sources.length,'Published source evidence'],['Stale sources',p.sources.filter(s=>s.status==='STALE').length,'Configured refresh expectation']]}/><section className="panel"><div className="panel-heading"><div><h2>Source observation register</h2><p>Observed sources only; not an expected-source completeness assessment.</p></div></div><div className="table-scroll"><table><thead><tr><th>Source</th><th>Oldest observation</th><th>Latest observation</th><th>Reporting institutions</th><th>Refresh expectation</th><th>Status</th></tr></thead><tbody>{p.sources.map(s=><tr key={s.sourceCode}><td>{s.sourceCode}</td><td>{date(s.oldestObservedAt)}</td><td>{date(s.latestObservedAt)}</td><td>{s.reportingInstitutions}</td><td>{s.refreshHours===null?'Not configured':s.refreshHours+' h'}</td><td>{human(s.status)}</td></tr>)}</tbody></table>{!p.sources.length&&<div className="empty">No eligible source observations in this scope.</div>}</div></section></>

}
