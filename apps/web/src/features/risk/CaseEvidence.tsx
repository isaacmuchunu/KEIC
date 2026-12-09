import {Panel} from '../../components/Panel';
import {dateTime,human} from '../../lib/format';
import type {CaseEvidence as Evidence} from './types';
const explain=(v:unknown)=>typeof v==='string'?v:v==null?'No explanation recorded.':JSON.stringify(v,null,2);
export function CaseEvidence({items}:{items:Evidence[]}){
 return <Panel title="Evaluation evidence" description="Recorded breaches and eligible latest clear evaluations. Values are not independent verification.">
  {items.length===0?<p className="p-4 text-sm text-keic-muted">No evidence returned.</p>:<div className="divide-y divide-keic-border">
   {items.map(e=><article className="p-4" key={e.id}>
    <div className="flex flex-wrap justify-between gap-2"><strong className="text-sm text-keic-navy">{human(e.result)} · Rule version {e.ruleVersion.version}</strong><span className="text-xs text-keic-muted">{dateTime(e.evaluatedAt)} EAT</span></div>
    <dl className="my-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
     {[['Observed value',e.indicator.suppressed?'Withheld':e.observedValue??'—'],['Rule comparator',human(e.ruleVersion.operator)+' '+e.ruleVersion.threshold],['Coverage',e.coverage??'—'],['Publication',String(e.indicator.publication.version)]].map(([label,val])=><div key={label}><dt className="text-keic-muted">{label}</dt><dd className="m-0 mt-1 font-semibold tabular-nums text-keic-navy">{val}</dd></div>)}
    </dl>
    <p className="whitespace-pre-wrap break-words text-sm text-keic-ink">{explain(e.explanation)}</p>
   </article>)}
  </div>}
 </Panel>;
}
