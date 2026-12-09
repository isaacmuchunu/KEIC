import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {useConfirmedMutation} from '../../hooks/useConfirmedMutation';
import {scenarioRepository} from '../../lib/api/scenarios';
import {human,dateTime} from '../../lib/format';
import type {Query} from '../../types';
import type {Mode} from './types';
import {OptimisationForm} from './OptimisationForm';
import {ScenarioComposer} from './ScenarioComposer';
import {ScenarioDetailView} from './ScenarioDetailView';
const modes:Record<string,Mode>={reported_enrolment:'ENROLMENT',teacher_coverage:'STAFFING',capacity_utilisation:'FACILITIES'};
export function ScenarioWorkspace({assignmentId,q,token,onLogout,canOptimise}:{assignmentId:string;q:Query;token:string;onLogout:()=>void;canOptimise:boolean}){
 const repo=scenarioRepository(token,assignmentId,q),mode=modes[q.metric],key=JSON.stringify([assignmentId,q,token]);
 const [id,I]=useState(''),[create,C]=useState(false),[optimise,O]=useState(false),[search,S]=useState('');
 const register=useScopedResource(key,!!q.periodId,async signal=>{const r=await repo.list(signal);if(!r.synthetic)throw Error();return r},onLogout),mutation=useConfirmedMutation(onLogout);
 const baseline=useScopedResource(key,create&&!!mode&&!!q.periodId&&!!q.publicationVersion,async signal=>{const r=await repo.baseline(mode,signal);if(!r.synthetic||r.baseline.rootId!==q.rootId||r.baseline.periodId!==q.periodId||r.baseline.publicationVersion!==q.publicationVersion||r.baseline.mode!==mode||r.baseline.metric!==q.metric||!/^[a-f0-9]{64}$/.test(r.baselineDigest))throw Error();return r},onLogout);
 if(id)return <div className="flex flex-col gap-4"><div><button className="secondary" onClick={()=>{I('');register.reload()}}>Return to scenario register</button></div><ScenarioDetailView key={id} id={id} repo={repo} onLogout={onLogout}/></div>;
 const d=register.data;if(!d)return q.periodId?<ResourceState error={register.error} onRetry={register.reload}/>:<div className="empty">Select an academic period.</div>;
 const rows=d.items.filter(x=>[x.title,x.state,x.mode].join(' ').toLowerCase().includes(search.toLowerCase()));
 return <div className="flex flex-col gap-4">{mutation.error&&<p className="notice" role="alert">{mutation.error}</p>}
 {d.canCreate&&<Panel title="Scenario planning" description="Compare 2–5 alternatives against one authorised publication."><div className="flex flex-col gap-3 p-4"><p className="text-sm text-keic-muted">Select reported enrolment, teacher coverage (whole-category HEADCOUNT), or capacity utilisation. Plans are evaluated by the server, never executed.</p><div><button className="secondary" disabled={mutation.busy||!mode||!q.publicationVersion} onClick={()=>{O(false);C(!create)}}>{create?'Cancel comparison':'Create comparison'}</button>{canOptimise&&mode&&mode!=='ENROLMENT'&&<button className="secondary ml-2" disabled={mutation.busy||!q.publicationVersion} onClick={()=>{O(!optimise);C(!optimise)}}>{optimise?'Cancel optimisation':'Optimise allocation'}</button>}</div></div></Panel>}
 {create&&d.canCreate&&mode&&(baseline.data?optimise&&canOptimise?<OptimisationForm data={baseline.data} repo={repo} onLogout={onLogout} onOpen={r=>{C(false);O(false);I(r);register.reload()}}/>:<ScenarioComposer key={baseline.data.baselineDigest} data={baseline.data} busy={mutation.busy} onCreate={input=>void mutation.execute(async()=>{const r=await repo.create(mode,input);if(!r.synthetic||!r.id)throw Error();return r},r=>{C(false);I(r.id)},register.reload)}/>:<ResourceState error={baseline.error} onRetry={baseline.reload}/>)}
 <Panel title="Scenario comparison register" description="Immutable assumption sets and independently reviewed synthetic comparisons" actions={<input className="search" aria-label="Search scenarios" placeholder="Search scenarios" value={search} onChange={e=>S(e.target.value)}/>}><div className="table-scroll"><table><thead><tr><th>Comparison</th><th>Target</th><th>Publication</th><th>State</th><th>Created (EAT)</th><th>Action</th></tr></thead><tbody>{rows.map(x=><tr key={x.id}><td>{x.title}</td><td>{human(x.mode)}</td><td>{x.publicationVersion}</td><td>{human(x.state)}</td><td>{dateTime(x.createdAt)}</td><td><button className="text-button" aria-label={'Open '+x.title} onClick={()=>I(x.id)}>Open</button></td></tr>)}</tbody></table></div>{!rows.length&&<p className="p-4 text-sm text-keic-muted">No matching scenarios.</p>}{d.truncated&&<p className="p-4 text-xs text-keic-muted">Latest 100 records only.</p>}</Panel></div>
}
