import {useState} from 'react';
import {ArrowLeft} from 'lucide-react';
import {useScopedResource} from '../../hooks/useScopedResource';
import {ResourceState} from '../../components/ResourceState';
import {interventionRepository} from '../../lib/api/interventions';
import type {SectionQuery} from '../../lib/api/workspace';
import type {Interventions} from '../../types';
import {InterventionSummary} from './InterventionSummary';
import {InterventionRegister} from './InterventionRegister';
import {InterventionDetailView} from './InterventionDetailView';
import {ProposalEditor} from './ProposalEditor';
export function InterventionWorkspace({data,assignmentId,q,token,onLogout,onRefresh}:{data:Interventions;assignmentId:string;q:SectionQuery;token:string;onLogout:()=>void;onRefresh:()=>void}){
 const repo=interventionRepository(token,assignmentId,q);
 const [selection,setSelection]=useState<{kind:'detail'|'draft';id:string}|null>(null);
 const resource=useScopedResource(JSON.stringify([assignmentId,q,token]),!selection,async signal=>{const r=await repo.list(signal);if(!r.synthetic)throw Error();return r},onLogout);
 if(selection)return <div className="flex flex-col gap-4">
  <div><button className="secondary" onClick={()=>{setSelection(null);onRefresh()}}><ArrowLeft size={15}/> Back to intervention register</button></div>
  {selection.kind==='detail'?<InterventionDetailView key={selection.id} id={selection.id} repo={repo} onLogout={onLogout}/>:<ProposalEditor caseId={selection.id} repo={repo} onLogout={onLogout} onSaved={id=>setSelection({kind:'detail',id})}/>}
 </div>;
 return <><InterventionSummary data={data}/>{resource.data?<InterventionRegister data={resource.data} onOpen={id=>setSelection({kind:'detail',id})} onDraft={id=>setSelection({kind:'draft',id})}/>:<div className="mt-4"><ResourceState error={resource.error} onRetry={resource.reload}/></div>}</>;
}
