import {useState,type FormEvent} from 'react';
import {Panel} from '../../components/Panel';
import {date,human,money} from '../../lib/format';
import type {Administration} from './types';
import type {AdminRepository} from '../../lib/api/administration';
type Grant=Parameters<AdminRepository['grant']>[0];
export function AssignmentPanel({data,busy,onGrant,onRevoke}:{data:Administration;busy:boolean;onGrant:(d:Grant)=>void;onRevoke:(id:string)=>void}){
 const [principalId,P]=useState(''),[roleId,R]=useState(''),[scope,S]=useState<'institution'|'jurisdiction'>('institution'),[area,A]=useState(''),[expiry,E]=useState(''),[confirm,F]=useState(false),[revoke,V]=useState('');
 function submit(e:FormEvent){e.preventDefault();const t=Date.parse(expiry+'+03:00');if(!busy&&confirm&&area&&roleId&&Number.isFinite(t)&&t>Date.now())onGrant({principalId,roleId,expiresAt:new Date(t).toISOString(),...(scope==='institution'?{institutionId:area}:{jurisdictionId:area})});}
 return <div className="flex flex-col gap-4">
 <Panel title="Grant an expiring assignment" description="Use the UUID of a provisioned active principal. No account creation or administrative escalation.">
 <form className="flex flex-col gap-3 p-4" onSubmit={submit}><fieldset disabled={busy} onChange={()=>F(false)} className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-2">
 <label className="field">Principal identifier<input required pattern="[0-9a-fA-F\-]{36}" maxLength={36} value={principalId} onChange={e=>P(e.target.value)}/></label>
 <label className="field">Grantable role<select required value={roleId} onChange={e=>R(e.target.value)}><option value="">Select role</option>{data.roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
 <label className="field">Scope type<select value={scope} onChange={e=>{S(e.target.value as typeof scope);A('')}}><option value="institution">Institution</option><option value="jurisdiction">Jurisdiction</option></select></label>
 <label className="field">Assigned area<select required value={area} onChange={e=>A(e.target.value)}><option value="">Select area</option>{(scope==='institution'?data.institutions:data.jurisdictions).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
 <label className="field">Expires (EAT; maximum 90 days)<input type="datetime-local" required value={expiry} onChange={e=>E(e.target.value)}/></label>
 </fieldset><label className="flex gap-2 text-xs"><input type="checkbox" checked={confirm} onChange={e=>F(e.target.checked)} disabled={busy}/>Confirm least-privilege assignment for this domain and purpose.</label><button className="primary" disabled={busy||!confirm||!roleId||!area} type="submit">Grant access</button></form>
 </Panel>
 <Panel title="Assignments and approval authorities" description="Selected organisation, domain, purpose and current geographic scope. Authority records are read-only.">
 <div className="table-scroll"><table><thead><tr><th>Principal ID</th><th>Role</th><th>Area</th><th>Expiry</th><th>Status</th><th>Approval authorities</th><th>Action</th></tr></thead><tbody>{data.assignments.map(a=><tr key={a.id}><td className="font-mono text-xs">{a.principalId}</td><td>{a.role}</td><td>{a.area??'—'}</td><td>{date(a.expiresAt)}</td><td>{a.active?'Active':'Inactive'}</td><td>{a.authorities.map((p,i)=><div key={i}>{human(p.category)} · {human(p.action)} · {p.monetaryLimit===null?'—':money(p.monetaryLimit)}</div>)}</td><td>{a.canRevoke&&(revoke===a.id?<div className="flex gap-2"><button className="secondary" disabled={busy} onClick={()=>{onRevoke(a.id);V('')}}>Confirm revoke</button><button className="text-button" onClick={()=>V('')}>Cancel</button></div>:<button className="text-button" disabled={busy} onClick={()=>V(a.id)}>Revoke</button>)}</td></tr>)}</tbody></table></div></Panel>
 </div>;
}
