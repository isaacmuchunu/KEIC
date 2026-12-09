import {useState,useRef,type FormEvent} from 'react';
import {Panel} from '../../components/Panel';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import type {ModelRepository} from '../../lib/api/models';
import type {ForecastResult} from '../forecast/types';
export function CaptureEvaluation({repo,data,historyYears,onLogout}:{repo:ModelRepository;data:ForecastResult;historyYears:number;onLogout:()=>void}){
 const [title,T]=useState(''),[confirm,C]=useState(false),[saved,S]=useState(''),request=useRef(crypto.randomUUID()),mutation=useConfirmedMutation(onLogout);
 function submit(e:FormEvent){e.preventDefault();if(!confirm||saved||!data.evidenceDigest||mutation.busy)return;void mutation.execute(async()=>{const r=await repo.create({title:title.trim(),measure:data.measure,historyYears,evidenceDigest:data.evidenceDigest!,requestId:request.current});if(!r.synthetic||!r.id)throw Error();return r},r=>S(r.id));}
 return <Panel title="Register model evaluation" description="Preserve this exact evaluation for independent advisory review."><form className="space-y-3 p-4" onSubmit={submit}><label className="field">Evaluation title<input required minLength={5} maxLength={120} disabled={!!saved||mutation.busy} value={title} onChange={e=>{T(e.target.value);C(false);request.current=crypto.randomUUID()}}/></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={confirm} disabled={!!saved||mutation.busy} onChange={e=>C(e.target.checked)}/>Confirm immutable evaluation evidence, not model deployment approval</label><button type="submit" className="primary" disabled={!confirm||!!saved||mutation.busy||!data.evidenceDigest}>Register evaluation</button>{saved&&<p role="status" className="notice">Evaluation registered. Open Model governance to review it.</p>}{mutation.error&&<p role="alert" className="notice">{mutation.error}</p>}</form></Panel>
}
