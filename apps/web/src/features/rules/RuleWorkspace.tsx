import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {DecisionConfirmation} from '../../components/DecisionConfirmation';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {ruleRepository} from '../../lib/api/rules';
import {human} from '../../lib/format';
import {RuleForm} from './RuleForm';
import type {DataQuery} from '../data/types';
import type {RuleVersion,RuleAction} from './types';
export function RuleWorkspace({assignmentId,q,token,onLogout}:{assignmentId:string;q:DataQuery;token:string;onLogout:()=>void}){
 const repo=ruleRepository(token,assignmentId,q),[form,F]=useState<{action:RuleAction|'draft';version?:RuleVersion}|null>(null);
 const resource=useScopedResource(JSON.stringify([assignmentId,q,token]),!!q.periodId,async signal=>{const r=await repo.list(signal);if(!r.synthetic)throw Error();return r},onLogout),mutation=useConfirmedMutation(onLogout);
 const d=resource.data;if(!d)return q.periodId?<ResourceState error={resource.error} onRetry={resource.reload}/>:<div className="empty">Select reporting period.</div>;
 const settled=()=>{F(null);resource.reload()};
 return <div className="flex flex-col gap-4">
 {mutation.error&&<p className="notice" role="alert">{mutation.error}</p>}{mutation.message&&!mutation.error&&<p className="notice" role="status">{mutation.message}</p>}
 {d.canDraft&&<div><button className="secondary" onClick={()=>F({action:'draft'})} disabled={mutation.busy}>New risk rule</button></div>}
 {form&&<><div><button className="secondary" disabled={mutation.busy} onClick={()=>F(null)}>Cancel</button></div>{form.action==='draft'||form.action==='revise'?<RuleForm key={form.version?.id??'draft'} data={d} prior={form.version} busy={mutation.busy} onSubmit={(input,draft)=>void mutation.execute(()=>form.version?repo.revise(form.version.id,input):repo.draft(draft!),()=>{},settled)}/>:<Panel title={human(form.action)+' rule version '+form.version?.version}><div className="p-4"><DecisionConfirmation label="Record rule decision" busy={mutation.busy} onSubmit={rationale=>void mutation.execute(()=>repo.decide(form.version!.id,form.action as 'approve'|'retire',rationale),()=>{},settled)}/></div></Panel>}</>}
 <Panel title="Versioned risk rule register" description="Institution-scoped · independent author and approver required"><div className="table-scroll"><table><thead><tr><th>Rule</th><th>Version</th><th>Indicator</th><th>Threshold</th><th>Coverage</th><th>Severity</th><th>State</th><th>Action</th></tr></thead><tbody>{d.items.flatMap(r=>r.versions.map(v=><tr key={v.id}><td>{r.name}</td><td>{v.version}</td><td>{human(v.definition.code)}</td><td>{v.operator} {v.threshold} {v.definition.unit}</td><td>{v.minimumCoverage}%</td><td>{human(v.severity)}</td><td>{human(v.state)}</td><td><div className="flex gap-2">{v.actions.map(a=><button key={a} className="text-button" disabled={mutation.busy} onClick={()=>F({action:a,version:v})}>{human(a)}</button>)}</div></td></tr>))}</tbody></table></div>{!d.items.length&&<p className="p-4 text-sm text-keic-muted">No rules in this assignment.</p>}{d.truncated&&<p className="p-4 text-xs text-keic-muted">Register bounded to 100 rules and 20 versions.</p>}</Panel>
 </div>
}
