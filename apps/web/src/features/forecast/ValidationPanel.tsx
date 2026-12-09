import {Panel} from '../../components/Panel';
import type {ForecastResult} from './types';
const fmt=(v:number)=>Intl.NumberFormat('en-KE',{maximumFractionDigits:3}).format(v);
export function ValidationPanel({data:d}:{data:ForecastResult}){
 if(!d.selection||!d.holdout)return null;
 const s=d.selection,h=d.holdout;
 return <Panel title="Temporal validation" description="Retrospective latest-publication evaluation, not point-in-time validation">
 <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">{[['Selection baseline MAE',s.naiveMAE],['Selection drift MAE',s.driftMAE],['Holdout selected MAE',h.mae],['Holdout baseline MAE',h.baselineMAE],['Holdout RMSE',h.rmse],['Holdout signed bias',h.bias]].map(([k,v])=><div key={k} className="rounded-keic border border-keic-border p-3"><small className="text-keic-muted">{k}</small><strong className="block text-xl tabular-nums text-keic-navy">{fmt(Number(v))}</strong></div>)}</div>
 <p className="px-4 pb-3 text-xs text-keic-muted">Selected {d.method==='DRIFT'?'drift':'last-value baseline'} on {s.count} chronological selection years; the final {h.count} holdout years were excluded from model selection. Error units: {d.unit}.</p>
 <div className="table-scroll"><table><thead><tr><th>Holdout year</th><th>Observed</th><th>Selected model</th><th>Last-value baseline</th></tr></thead><tbody>{h.rows.map(r=><tr key={r.year}><td>{r.year}</td><td>{fmt(r.actual)}</td><td>{fmt(r.estimate)}</td><td>{fmt(r.baseline)}</td></tr>)}</tbody></table></div>
 <div className="p-4 text-xs text-keic-muted">A projection is withheld when the selected method underperforms the holdout baseline. The holdout is not independent of the displayed error range.</div></Panel>
}
