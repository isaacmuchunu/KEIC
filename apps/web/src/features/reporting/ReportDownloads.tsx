import {useEffect,useRef,useState} from 'react';
import {Download} from 'lucide-react';
import {ApiError} from '../../lib/api/http';
import {Panel} from '../../components/Panel';
import type {ReportingRepository} from '../../lib/api/reporting';
import type {ReportFormat} from './types';
const mime:Record<ReportFormat,string>={PDF:'application/pdf',XLSX:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',CSV:'text/csv;charset=utf-8'};
export function ReportDownloads({id,repo,onLogout}:{id:string;repo:ReportingRepository;onLogout:()=>void}){
 const [busy,B]=useState<ReportFormat|null>(null),[error,E]=useState('');const abort=useRef<AbortController|null>(null);
 useEffect(()=>()=>abort.current?.abort(),[]);
 async function download(format:ReportFormat){
  if(abort.current)return;const ac=new AbortController();abort.current=ac;B(format);E('');
  try{const d=await repo.download(id,format,ac.signal);
   if(ac.signal.aborted)return;
   if(!d.synthetic||d.format!==format||!/^KEIC-SYNTHETIC-[a-z0-9_]+-r\d+\.(pdf|xlsx|csv)$/.test(d.filename)||!d.filename.endsWith('.'+format.toLowerCase())||d.base64.length>12000000||!/^[a-f0-9]{64}$/.test(d.sha256))throw Error();
   const bytes=Uint8Array.from(atob(d.base64),c=>c.charCodeAt(0));
   const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
   if(ac.signal.aborted)return;if(actual!==d.sha256)throw Error();
   const url=URL.createObjectURL(new Blob([bytes],{type:mime[format]}));const a=document.createElement('a');a.href=url;a.download=d.filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){if(!ac.signal.aborted){if(e instanceof ApiError&&e.status===401)onLogout();else E(e instanceof ApiError?e.message:'Download could not be verified. No file was saved.');}}
  finally{if(!ac.signal.aborted){B(null);abort.current=null;}}
 }
 return <Panel title="Approved report downloads" description="The server revalidates eligibility and records the export digest."><div className="flex flex-wrap gap-2 p-4">{(['PDF','XLSX','CSV'] as ReportFormat[]).map(f=><button className="secondary" key={f} disabled={!!busy} onClick={()=>void download(f)}><Download size={15}/>{busy===f?'Checking…':'Download '+f}</button>)}{error&&<p role="alert" className="w-full text-sm text-red-700">{error}</p>}</div></Panel>
}
