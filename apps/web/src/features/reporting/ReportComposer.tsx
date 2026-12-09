import {useState,type FormEvent} from 'react';
import {Panel} from '../../components/Panel';
import {human} from '../../lib/format';
import type {Query} from '../../types';
import type {ReportCreate,ReportRecord,ReportTemplate} from './types';
const labels:Record<ReportTemplate,string>={INDICATOR_BRIEF:'Indicator brief',DETAILED_REGISTER:'Detailed geographic register'};
export function ReportComposer({q,prior,busy,onCreate}:{q:Query;prior?:ReportRecord;busy:boolean;onCreate:(input:ReportCreate)=>void}){
 const [title,T]=useState(prior?.title??''),[template,S]=useState<ReportTemplate>(prior?.template??'INDICATOR_BRIEF'),[confirm,C]=useState(false);
 const compatible=!prior||prior.metric===q.metric;
 const ready=!!q.metric&&q.publicationVersion>0&&title.trim().length>=5&&compatible;
 function submit(e:FormEvent){e.preventDefault();if(!busy&&confirm&&ready)onCreate({title:title.trim(),template,predecessorId:prior?.id});}
 return <Panel title={prior?'Create successor revision':'Compose a report'} description="The server freezes the authorised aggregate, publication and lineage. A saved draft is not an approved report.">
 <form className="flex flex-col gap-4 p-4" onSubmit={submit}><fieldset disabled={busy} onChange={()=>C(false)} className="m-0 flex flex-col gap-3 border-0 p-0">
 <div className="grid gap-3 sm:grid-cols-2"><label className="field">Report title<input value={title} onChange={e=>T(e.target.value)} required minLength={5} maxLength={120}/></label><label className="field">Report template<select value={template} disabled={!!prior} onChange={e=>S(e.target.value as ReportTemplate)}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
 <div className="rounded-keic border border-keic-border bg-keic-canvas p-3 text-sm"><strong>{human(q.metric||'No indicator selected')}</strong><p className="text-xs text-keic-muted">Publication {q.publicationVersion||'unavailable'} · {human(q.domain)} · {q.purpose}</p><p className="mt-1 break-all text-xs">Dimensions: {q.dimensions??'{}'}</p></div>
 {!compatible&&<p className="notice">Select the original indicator in the reporting filters to revise this report.</p>}
 <p className="text-xs text-keic-muted">Latest publication, complete institutional reporting and fresh sources are required. The detailed template includes all returned geographic groups; the brief includes only the scoped total.</p>
 </fieldset><label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirm} disabled={busy} onChange={e=>C(e.target.checked)}/>Confirm creation of an immutable synthetic report version for independent review.</label><button className="primary" disabled={busy||!confirm||!ready} type="submit">{busy?'Creating…':'Save report draft'}</button></form></Panel>
}
