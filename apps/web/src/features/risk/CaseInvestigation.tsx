import {useState,useRef,useEffect} from 'react';
import {ArrowLeft} from 'lucide-react';
import {riskRepository} from '../../lib/api/risk';
import {ApiError} from '../../lib/api/http';
import type {SectionQuery} from '../../lib/api/workspace';
import {useScopedResource} from '../../hooks/useScopedResource';
import {ResourceState} from '../../components/ResourceState';
import {Panel} from '../../components/Panel';
import {date,human} from '../../lib/format';
import {CaseEvidence} from './CaseEvidence';
import {CaseHistory} from './CaseHistory';
import {CaseActionForm} from './CaseActionForm';
import type {CaseMutation} from './types';
export function CaseInvestigation({id,assignmentId,q,token,onBack,onLogout}:{id:string;assignmentId:string;q:SectionQuery;token:string;onBack:()=>void;onLogout:()=>void}){
 const resource=useScopedResource(JSON.stringify([assignmentId,id,q,token]),true,async signal=>{
  const d=await riskRepository(token).detail(assignmentId,id,q,signal);
  if(d.case.id!==id||d.synthetic!==true)throw Error('Unexpected case response');
  return d;
 },onLogout);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 const pending=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 async function act(mutation:CaseMutation){
  if(pending.current||!resource.data||resource.data.readOnly||!resource.data.actions.includes(mutation.action))return;
  pending.current=true;setBusy(true);setMessage('');
  try{
   const r=await riskRepository(token).act(assignmentId,id,q,mutation);
   if(r.id!==id||r.version!==mutation.expectedVersion+1||r.synthetic!==true)throw Error();
   if(alive.current){setFailed(false);setMessage('Decision recorded. Case version '+r.version+'.');}
  }catch(e){
   if(!alive.current)return;
   if(e instanceof ApiError&&e.status===401){onLogout();return;}
   setFailed(true);setMessage(e instanceof ApiError?e.message:'The result could not be confirmed. Reloaded records may contain the decision; do not resubmit blindly.');
  }finally{
   pending.current=false;
   if(alive.current){setBusy(false);resource.reload();}
  }
 }
 const d=resource.data;
 return <div className="flex flex-col gap-4">
  <div><button className="secondary" onClick={onBack} disabled={busy}><ArrowLeft size={15}/> Back to review queue</button></div>
  {message&&<p role={failed?'alert':'status'} className="rounded-keic border border-keic-border bg-white p-3 text-sm">{message}</p>}
  {!d?<ResourceState error={resource.error} onRetry={resource.reload} label="Loading case evidence…"/>:<>
   <Panel title={d.case.rule} description={d.case.institution.name+' · '+d.case.institution.code}>
    <dl className="m-0 grid grid-cols-2 gap-4 p-4 lg:grid-cols-4">
     { [['State',human(d.case.state)],['Severity',human(d.case.severity)],['Review due',date(d.case.reviewDueAt)],['Assignment',d.case.assigned?'Assigned':'Unassigned'],['Opened',date(d.case.openedAt)],['Version',String(d.case.version)],['Escalation level',String(d.case.escalationLevel)]].map(([k,v])=><div key={k}><dt className="text-xs text-keic-muted">{k}</dt><dd className="m-0 mt-1 break-words text-sm font-semibold text-keic-navy">{v}</dd></div>)}
    </dl>
   </Panel>
   {d.truncated&&<p className="text-xs text-keic-muted">Evidence or history limited to the latest 100 entries.</p>}
   <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
    <div className="flex min-w-0 flex-col gap-4"><CaseEvidence items={d.evidence}/><CaseHistory items={d.history}/></div>
    <div className="min-w-0"><CaseActionForm key={d.case.version} detail={d} busy={busy} onSubmit={act}/></div>
   </div>
  </>}
 </div>;
}
