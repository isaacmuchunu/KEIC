import {RegisterSummary} from '../../components/RegisterSummary';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {administrationRepository} from '../../lib/api/administration';
import type {DataQuery} from '../data/types';
import {RegistryPanel} from './RegistryPanel';
import {SchoolForm,SourceForm} from './RegistryForms';
import {AssignmentPanel} from './AssignmentPanel';
import {ReferencePanels} from './ReferencePanels';
export function AdministrationView({assignmentId,q,token,onLogout}:{assignmentId:string;q:DataQuery;token:string;onLogout:()=>void}){
 const repo=administrationRepository(token,assignmentId,q),resource=useScopedResource(JSON.stringify([assignmentId,q,token]),!!q.periodId,async signal=>{const r=await repo.read(signal);if(!r.synthetic)throw Error();return r},onLogout),mutation=useConfirmedMutation(onLogout);
 const d=resource.data;if(!d)return q.periodId?<ResourceState error={resource.error} onRetry={resource.reload}/>:<div className="empty">Select reporting period.</div>;
 const submit=(fn:()=>Promise<unknown>)=>void mutation.execute(fn,()=>{},resource.reload);
 return <div className="flex flex-col gap-4">
 <RegisterSummary label="Authorised configuration summary" bounded={d.truncated} items={[...(d.permissions.registry?[{label:'Registered institutions',value:d.institutions.length},{label:'Jurisdictions',value:d.jurisdictions.length}]:[]),...(d.permissions.assign?[{label:'Active visible assignments',value:d.assignments.filter(a=>a.active).length}]:[]),...(d.permissions.source?[{label:'Enabled source channels',value:d.sources.filter(s=>s.enabled).length}]:[]),...(d.permissions.academic?[{label:'Curriculum versions',value:d.curricula.length}]:[])]}/>
 {mutation.error&&<p role="alert" className="notice">{mutation.error}</p>}{mutation.message&&!mutation.error&&<p role="status" className="notice">{mutation.message}</p>}
 {d.permissions.createSchool&&<SchoolForm data={d} busy={mutation.busy} onCreate={input=>submit(()=>repo.school(input))}/>}
 {d.permissions.registry&&<RegistryPanel data={d}/>}
 {d.permissions.assign&&<AssignmentPanel data={d} busy={mutation.busy} onGrant={input=>submit(()=>repo.grant(input))} onRevoke={id=>submit(()=>repo.revoke(id))}/>}
 {d.permissions.createSource&&<SourceForm busy={mutation.busy} onCreate={input=>submit(()=>repo.source(input))}/>}
 <ReferencePanels data={d}/>{d.truncated&&<p className="text-xs text-keic-muted">Some records are outside the bounded register page.</p>}
 </div>;
}
