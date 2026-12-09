import {useState} from 'react';
import {Panel} from '../../components/Panel';
import {ResourceState} from '../../components/ResourceState';
import {useScopedResource} from '../../hooks/useScopedResource';
import {forecastRepository} from '../../lib/api/forecast';
import {human} from '../../lib/format';
import type {Query} from '../../types';
import type {Measure} from './types';
import {CaptureEvaluation} from '../models/CaptureEvaluation';
import {modelRepository} from '../../lib/api/models';
import {ForecastChart} from './ForecastChart';
import {ValidationPanel} from './ValidationPanel';
const measures:Record<string,Measure>={reported_enrolment:'ENROLMENT',teacher_coverage:'STAFF_REQUIREMENT',capacity_utilisation:'FACILITY_OCCUPANCY'};
const names:Record<Measure,string>={ENROLMENT:'Reported enrolment',STAFF_REQUIREMENT:'Reported staffing requirement',FACILITY_OCCUPANCY:'Reported facility occupancy'};
const fmt=(v:number)=>Intl.NumberFormat('en-KE',{maximumFractionDigits:2}).format(v);
export function ForecastWorkspace({assignmentId,q,token,onLogout,canRegister}:{assignmentId:string;q:Query;token:string;onLogout:()=>void;canRegister:boolean}){
 const measure=measures[q.metric], [years,Y]=useState(12),[requested,R]=useState('');
 const key=JSON.stringify([assignmentId,q.rootId,q.periodId,q.domain,q.purpose,q.metric,q.dimensions,q.publicationVersion,years,token]);
 const ready=!!measure&&!!q.periodId&&!!q.publicationVersion,enabled=ready&&requested===key;
 const resource=useScopedResource(key,enabled,async signal=>{const r=await forecastRepository(token,assignmentId,q).evaluate(measure,years,signal);if(r.rootId!==q.rootId||r.periodId!==q.periodId||r.publicationVersion!==q.publicationVersion||r.measure!==measure||r.synthetic!==true||r.operationalAction!==false||r.validationMode!=='RETROSPECTIVE_LATEST_PUBLICATION_NOT_POINT_IN_TIME')throw Error('Unexpected forecast response');return r},onLogout);
 const d=resource.data,p=d?.projection;
 return <div className="flex flex-col gap-4">
 <Panel title="Forecast configuration" description="One-year-ahead, same academic term · exploratory planning only"><div className="flex flex-col gap-4 p-4"><div className="grid gap-3 sm:grid-cols-2"><div className="rounded-keic border border-keic-border bg-keic-canvas p-3"><small className="text-keic-muted">Forecast target</small><strong className="block text-keic-navy">{measure?names[measure]:'Select a supported indicator'}</strong><small>Publication {q.publicationVersion||'—'}</small></div><label className="field">Consecutive matched-term years<select value={years} onChange={e=>Y(Number(e.target.value))}>{[12,13,14,15,16].map(n=><option key={n} value={n}>{n} years</option>)}</select></label></div>
 <p className="text-xs text-keic-muted">Use reported enrolment, teacher coverage (forecasts its reported requirement, not the ratio), or capacity utilisation (forecasts reported occupancy, not normative capacity demand). Latest completed matched term and stable measurement support are mandatory.</p><div><button className="primary" disabled={!ready||resource.loading} onClick={()=>{R(key);resource.reload()}}>{resource.loading?'Evaluating…':'Evaluate forecast'}</button></div></div></Panel>
 {enabled&&!d&&<ResourceState error={resource.error} onRetry={resource.reload}/>}
 {d?.status==='INSUFFICIENT_DATA'&&<Panel title="Forecast withheld"><div className="p-4"><strong className="text-keic-navy">{human(d.reason??'Insufficient data')}</strong><p className="mt-2 text-sm text-keic-muted">No missing values have been substituted or extrapolated. Review historical term coverage, membership, source contracts and reporting support.</p></div></Panel>}
 {!!d?.observations.length&&<>{p?<Panel title={'Exploratory projection · '+p.year}><div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3"><div><small className="text-keic-muted">Estimate</small><strong className="block text-3xl tabular-nums text-keic-navy">{fmt(p.estimate)}</strong><small>{d.unit}</small></div><div><small className="text-keic-muted">Lower error bound</small><strong className="block text-2xl">{fmt(p.lower)}</strong></div><div><small className="text-keic-muted">Upper error bound</small><strong className="block text-2xl">{fmt(p.upper)}</strong></div></div><p className="notice m-4">Uncalibrated historical-error range, not a statistical prediction interval or a budget/staffing recommendation.</p></Panel>:<p className="notice">Projection withheld: the selected method underperformed the last-value holdout baseline.</p>}<ForecastChart data={d}/><ValidationPanel data={d}/>{canRegister&&d.holdout&&d.evidenceDigest&&<CaptureEvaluation key={d.evidenceDigest} repo={modelRepository(token,assignmentId,q)} data={d} historyYears={years} onLogout={onLogout}/>}<Panel title="Evidence and limitations"><div className="space-y-2 p-4 text-xs text-keic-muted">{d.limitations?.map(x=><p key={x}>{x}</p>)}<p className="break-all">Lineage digest: <code>{d.lineageDigest}</code></p><p className="break-all">Measurement support digest: <code>{d.measurementSupportDigest}</code></p><p>Model policy: {d.policy.version}</p></div></Panel></>}
 </div>
}
