import {useState,type ReactNode,type FormEvent} from 'react';
export function DecisionConfirmation({label,busy,ready=true,children,onSubmit}:{label:string;busy:boolean;ready?:boolean;children?:ReactNode;onSubmit:(rationale:string)=>void}){
 const [rationale,setRationale]=useState(''),[confirmed,setConfirmed]=useState(false);
 const valid=ready&&confirmed&&rationale.trim().length>=5&&!busy;
 function submit(e:FormEvent){e.preventDefault();if(valid)onSubmit(rationale.trim())}
 return <form className="flex min-w-0 flex-col gap-3" onSubmit={submit}>
  <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0" disabled={busy} onChange={()=>setConfirmed(false)}>
   {children}
   <label className="flex flex-col gap-1 text-xs font-semibold">Decision rationale<textarea className="min-h-20 rounded-keic border border-keic-border p-2 text-sm font-normal" required minLength={5} maxLength={500} value={rationale} onChange={e=>setRationale(e.target.value)}/></label>
  </fieldset>
  <label className="flex items-start gap-2 text-xs"><input type="checkbox" disabled={busy} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I confirm this action for the current record version.</label>
  <button className="primary" type="submit" disabled={!valid}>{busy?'Submitting…':label}</button>
 </form>;
}
