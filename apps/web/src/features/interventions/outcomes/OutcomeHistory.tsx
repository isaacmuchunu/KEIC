import {Panel} from '../../../components/Panel';
import {dateTime,human} from '../../../lib/format';
import type {OutcomeRecord} from './types';
export function OutcomeHistory({items}:{items:OutcomeRecord[]}){
 return <Panel title="Independent verification history" description="Observed change is not causal impact.">
  {!items.length?<p className="p-4 text-sm text-keic-muted">No outcome verification recorded.</p>:<div className="divide-y divide-keic-border">{items.map(o=><article key={o.id} className="p-4">
   <div className="flex flex-wrap justify-between gap-2"><strong className="text-keic-navy">{human(o.result)}</strong><small className="text-keic-muted">{dateTime(o.verifiedAt)} EAT · Sequence {o.implementationSequence}</small></div>
   {o.measurement&&<><dl className="my-3 grid grid-cols-3 gap-3">{[['Baseline',o.measurement.baseline],['Follow-up',o.measurement.followup],['Target',o.measurement.target]].map(([k,v])=><div key={k}><dt className="text-xs text-keic-muted">{k}</dt><dd className="m-0 break-words text-xl font-semibold tabular-nums text-keic-navy">{v}</dd></div>)}</dl><p className="text-xs text-keic-muted">{o.measurement.unit} · {o.measurement.targetMet?'Target met':'Target not met'} · {human(o.measurement.direction)}</p></>}
   <h3 className="mt-4">Conclusion</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm">{o.conclusion}</p><h3 className="mt-3">Limitations</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm">{o.limitations}</p>
  </article>)}</div>}
 </Panel>
}
