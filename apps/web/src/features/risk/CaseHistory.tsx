import {Panel} from '../../components/Panel';
import {dateTime,human} from '../../lib/format';
import type {CaseTransition} from './types';
export function CaseHistory({items}:{items:CaseTransition[]}){
 return <Panel title="Case history" description="Append-only workflow record · newest first">
  {items.length===0?<p className="p-4 text-sm text-keic-muted">No recorded transitions.</p>:<ol className="m-0 list-none divide-y divide-keic-border p-0">
   {items.map(t=><li key={t.sequence} className="flex gap-3 p-4">
    <span className="mt-1 size-2 shrink-0 rounded-full bg-keic-teal"/>
    <div className="min-w-0"><strong className="text-sm text-keic-navy">{human(t.action)} · {human(t.toState)}</strong>
     <div className="mt-1 text-xs text-keic-muted">Sequence {t.sequence} · {dateTime(t.occurredAt)} EAT</div>
     <p className="mt-2 break-words text-sm">{t.rationale}</p>
    </div>
   </li>)}
  </ol>}
 </Panel>;
}
