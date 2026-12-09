import {useState} from 'react';
import {Panel} from '../../../components/Panel';
import {DecisionConfirmation} from '../../../components/DecisionConfirmation';
import {dateTime,human} from '../../../lib/format';
import {EvidenceForm} from './EvidenceForm';
import type {Task,TaskInput,EvidenceInput} from './types';
export function TaskCard({task:t,version,busy,onTask,onEvidence}:{task:Task;version:number;busy:boolean;onTask:(input:TaskInput)=>void;onEvidence:(input:EvidenceInput)=>void}){
 const [action,setAction]=useState<'start'|'complete'|'evidence'|null>(null);
 return <Panel title={t.title} description={human(t.state)+' · Attempt '+t.attempt+(t.assignedToMe?' · Assigned to you':'')} actions={<span className="text-xs text-keic-muted">{t.overdue?'Overdue · ':''}{dateTime(t.dueAt)} EAT</span>}>
  <div className="flex min-w-0 flex-col gap-3 p-4">
   <div className="flex flex-wrap gap-2">
    {t.canStart&&<button className="secondary" disabled={busy} onClick={()=>setAction('start')}>Start task</button>}
    {t.canRecord&&<button className="secondary" disabled={busy} onClick={()=>setAction('evidence')}>Add evidence</button>}
    {t.canComplete&&<button className="secondary" disabled={busy} onClick={()=>setAction('complete')}>Complete task</button>}
   </div>
   {action&&<div className="rounded-keic border border-keic-border p-3"><button className="text-button mb-3" disabled={busy} onClick={()=>setAction(null)}>Cancel action</button>
    {action==='evidence'?<EvidenceForm task={t} version={version} busy={busy} onSubmit={onEvidence}/>:<DecisionConfirmation key={action} label={action==='start'?'Confirm start':'Confirm completion'} busy={busy} onSubmit={rationale=>onTask({action,expectedVersion:version,taskVersion:t.version,rationale})}/>}
   </div>}
   <h3>Evidence history</h3>
   {!t.evidence.length&&<p className="text-xs text-keic-muted">No evidence registered.</p>}
   {t.evidence.map(e=><div className="min-w-0 border-t border-keic-border pt-3 text-sm" key={e.id}><strong className="break-all">{e.artifactRef}</strong><div className="my-1 text-xs text-keic-muted">Attempt {e.attempt}{e.attempt!==t.attempt?' · Historical':''} · {dateTime(e.submittedAt)} EAT</div><p className="break-words">{e.description}</p><code className="block break-all text-xs text-keic-muted">{e.artifactHash}</code></div>)}
  </div>
 </Panel>;
}
