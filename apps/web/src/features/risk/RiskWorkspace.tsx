import {useState} from 'react';
import type {Priority} from '../../types';
import type {SectionQuery} from '../../lib/api/workspace';
import {CaseQueue} from './CaseQueue';
import {CaseInvestigation} from './CaseInvestigation';
export function RiskWorkspace({data,assignmentId,q,token,onLogout,onRefresh}:{data:Priority;assignmentId:string;q:SectionQuery;token:string;onLogout:()=>void;onRefresh:()=>void}){
 const [id,setId]=useState<string|null>(null);
 if(id)return <CaseInvestigation key={id} id={id} assignmentId={assignmentId} q={q} token={token} onLogout={onLogout} onBack={()=>{setId(null);onRefresh()}}/>;
 return <CaseQueue data={data} onOpen={setId}/>;
}
