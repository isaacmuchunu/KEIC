import {Panel} from '../../components/Panel';
import {human} from '../../lib/format';
import {levelLabels} from '../../lib/education-levels';
import type {SchoolMasterPreview} from './types';
export function SchoolMasterPreviewPanel({result:r}:{result:SchoolMasterPreview}){
 return <Panel title="School master reconciliation" description="Preview only. No changes to institution identities, levels or memberships."><div className="space-y-4 p-4">
 <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{['MATCHED','REVIEW_REQUIRED','UNRESOLVED_IDENTIFIER','UNRESOLVED_JURISDICTION','DUPLICATE_INPUT'].map(s=><div key={s} className="rounded-keic border border-keic-border p-3"><small className="text-keic-muted">{human(s)}</small><strong className="block text-xl tabular-nums">{r.items.filter(x=>x.status===s).length}</strong></div>)}</div>
 <p className="break-all text-xs text-keic-muted">File digest: <code>{r.sha256}</code></p>
 <div className="table-scroll"><table><thead><tr><th>Row / source code</th><th>Submitted institution</th><th>Education sub-county</th><th>Offered levels</th><th>Reconciliation</th></tr></thead><tbody>{r.items.map(x=><tr key={x.row}><td>{x.row} · {x.externalCode}</td><td>{x.submittedName}{x.matchedSchool&&<small className="block text-keic-muted">Registry: {x.matchedSchool.name} · {x.matchedSchool.code}</small>}</td><td>{x.submittedSubCounty}</td><td>{x.submittedLevels.map(l=>levelLabels[l]??l).join(', ')}</td><td>{human(x.status)}{x.differences.length>0&&<small className="block text-keic-muted">{x.differences.map(human).join(', ')}</small>}</td></tr>)}</tbody></table></div>
 </div></Panel>
}
