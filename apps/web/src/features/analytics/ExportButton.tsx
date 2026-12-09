import {useEffect,useRef,useState} from 'react';
import {Download} from 'lucide-react';
import {workspaceRepository} from '../../lib/api/workspace';
import {ApiError} from '../../lib/api/http';
import type {Query} from '../../types';
export function ExportButton({assignmentId,q,token,onLogout}:{assignmentId:string;q:Query;token:string;onLogout:()=>void}){
 const [busy,B]=useState(false),[error,E]=useState('');const abort=useRef<AbortController|null>(null);
 useEffect(()=>()=>abort.current?.abort(),[]);
 async function download(){if(abort.current)return;const ac=new AbortController();abort.current=ac;B(true);E('');
 try{const r=await workspaceRepository(token).exportReport(assignmentId,{...q,geometryMode:'NONE'},ac.signal);if(ac.signal.aborted)return;if(!r.synthetic||!/^KEIC-SYNTHETIC-[a-z0-9_]+-v\d+\.csv$/.test(r.filename))throw Error();
 const url=URL.createObjectURL(new Blob([r.csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=r.filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(e){if(!ac.signal.aborted){if(e instanceof ApiError&&e.status===401)onLogout();else E(e instanceof ApiError&&e.status===409?'Export withheld: current, complete and fresh synthetic data required.':e instanceof ApiError?e.message:'Export could not be confirmed.');}}
 finally{if(!ac.signal.aborted){B(false);abort.current=null;}}
 }
 return <div className="flex flex-col items-start gap-2"><button className="secondary" disabled={busy} onClick={()=>void download()}><Download size={15}/>{busy?'Checking quality…':'Export synthetic CSV'}</button>{error&&<p role="alert" className="text-xs text-keic-muted">{error}</p>}</div>
}
