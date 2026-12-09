import {useState} from 'react';
import {Panel} from '../../../components/Panel';
import {DecisionConfirmation} from '../../../components/DecisionConfirmation';
import {dateTime} from '../../../lib/format';
import type {Execution,AssignmentInput} from './types';
export function MilestoneAssignment({data,busy,onAssign}:{data:Execution;busy:boolean;onAssign:(input:AssignmentInput)=>void}){
 const [owners,setOwners]=useState<Record<number,string>>({});
 const ready=data.milestones.length>0&&data.milestones.every(m=>data.assignees.some(a=>a.id===owners[m.key]));
 return <Panel title="Assign approved milestones" description="Each milestone requires exactly one authorised worker.">
  <div className="p-4">{!data.assignees.length?<p className="text-sm text-keic-muted">No eligible workers in the selected organisation and institution.</p>:<DecisionConfirmation label="Assign milestones" busy={busy} ready={ready} onSubmit={rationale=>onAssign({expectedVersion:data.version,rationale,assignments:data.milestones.map(m=>({milestoneKey:m.key,assigneeId:owners[m.key]}))})}>
   {data.milestones.map(m=><label className="field" key={m.key}>{m.title}<span className="text-xs text-keic-muted">{dateTime(m.dueAt)} EAT</span><select aria-label={'Worker for '+m.title} required value={owners[m.key]??''} onChange={e=>setOwners(v=>({...v,[m.key]:e.target.value}))}><option value="">Select worker</option>{data.assignees.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label>)}
  </DecisionConfirmation>}</div>
 </Panel>;
}
