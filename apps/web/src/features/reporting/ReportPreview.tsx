import {EnrolmentProfileChart} from './EnrolmentProfileChart';
import {Panel} from '../../components/Panel';
import {human,dateTime} from '../../lib/format';
import type {ReportDetail} from './types';
export function ReportPreview({report:r}:{report:ReportDetail}){
 const p=r.payload;
 if(!p)return <Panel title="Report preview withheld"><p className="notice m-4">The saved aggregate is no longer eligible under the current publication, scope or freshness policy. Historical metadata is retained; content and downloads are withheld.</p></Panel>;
 const rows=r.template==='INDICATOR_BRIEF'?p.rows.slice(0,1):p.rows;
 return <Panel title="Report preview" description="Synthetic data only · not an official report">
 <div className="border-b border-keic-border bg-keic-canvas p-4"><div className="text-xs font-semibold tracking-wider text-keic-teal">KEIC / {human(r.template)}</div><h3 className="mt-2 text-lg font-semibold text-keic-navy">{r.title}</h3><p className="text-sm">{p.rootName} · {p.periodCode} · Publication {p.publicationVersion}</p>
 <dl className="my-3 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-xs text-keic-muted">Indicator</dt><dd className="m-0">{human(p.metric)} v{p.metricVersion}</dd></div><div><dt className="text-xs text-keic-muted">Observation range (EAT)</dt><dd className="m-0">{dateTime(p.oldestObservation)} — {dateTime(p.latestObservation)}</dd></div><div><dt className="text-xs text-keic-muted">Dimensions</dt><dd className="m-0 break-all font-mono text-xs">{p.dimensions}</dd></div><div><dt className="text-xs text-keic-muted">Report digest</dt><dd className="m-0 break-all font-mono text-xs">{r.digest}</dd></div></dl></div>
 {r.template==='ENROLMENT_PROFILE'&&<EnrolmentProfileChart rows={rows}/>}
 <div className="table-scroll"><table><thead><tr><th>{r.template==='ENROLMENT_PROFILE'?'Grade / stage and sex':'Area'}</th><th>Code</th><th>Observed value</th><th>Unit</th><th>Reporting / expected</th><th>Coverage</th></tr></thead><tbody>{rows.map((x,i)=><tr key={i}><td className={i===0?'font-semibold':''}>{x.name}</td><td>{x.code}</td><td className="tabular-nums">{x.value}</td><td>{x.unit}</td><td>{x.reporting} / {x.expected}</td><td>{x.coverage}%</td></tr>)}</tbody></table></div>
 <p className="p-4 text-xs text-keic-muted">Reporting coverage is institution-based, not measurement-cell completeness. Lineage digest: <span className="break-all font-mono">{p.lineageDigest}</span></p>
 </Panel>;
}
