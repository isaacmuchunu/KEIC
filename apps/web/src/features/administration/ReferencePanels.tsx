import {Panel} from '../../components/Panel';
import {date} from '../../lib/format';
import type {Administration} from './types';
export function ReferencePanels({data}:{data:Administration}){
 return <div className="flex flex-col gap-4">
 {data.permissions.academic&&<Panel title="Academic curriculum references"><div className="table-scroll"><table><thead><tr><th>Curriculum</th><th>Code</th><th>Effective from</th><th>Effective until</th></tr></thead><tbody>{data.curricula.map(c=><tr key={c.id}><td>{c.name}</td><td>{c.code}</td><td>{date(c.validFrom)}</td><td>{date(c.validUntil)}</td></tr>)}</tbody></table></div></Panel>}
 {data.permissions.source&&<Panel title="Source catalogue and contract status"><div className="table-scroll"><table><thead><tr><th>Source</th><th>Status</th><th>Refresh hours</th><th>Contracts</th></tr></thead><tbody>{data.sources.map(s=><tr key={s.id}><td>{s.name} · {s.code}</td><td>{s.enabled?'Enabled':'Disabled'}</td><td>{s.refreshHours??'—'}</td><td>{s.contracts.map(c=><div key={c.version}>v{c.version} · {c.approved?'Approved':'Draft'} · {date(c.validFrom)}</div>)}</td></tr>)}</tbody></table></div></Panel>}
 </div>;
}
