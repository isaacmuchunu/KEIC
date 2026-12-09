import {Panel} from '../../components/Panel';
import {human,dateTime} from '../../lib/format';
import type {MonitorHistory} from './types';
export function MonitoringHistory({items}:{items:MonitorHistory[]}){
 return <Panel title="Recorded evidence checks" description="Latest 20 checks; historical results are not current assurance."><div className="table-scroll"><table><thead><tr><th>Checked (EAT)</th><th>Evaluation version</th><th>Publication</th><th>Status</th><th>Reason</th></tr></thead><tbody>{items.map(c=><tr key={c.id}><td>{dateTime(c.createdAt)}</td><td>{c.evaluationVersion}</td><td>{c.publicationVersion??'—'}</td><td>{human(c.status)}</td><td>{human(c.reason)}</td></tr>)}</tbody></table></div>{!items.length&&<p className="p-4 text-sm text-keic-muted">No portfolio monitoring checks recorded.</p>}</Panel>
}
