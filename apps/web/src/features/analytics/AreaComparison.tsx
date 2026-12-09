import {useState,useId} from 'react';
import {Panel} from '../../components/Panel';
import type {GeographicReport} from '../../types';
const fmt=(v:string|null)=>v===null?'—':v;
export function AreaComparison({report}:{report:GeographicReport}){
 const [open,O]=useState(false),[page,P]=useState(0),id=useId();
 const items=[...report.items].sort((a,b)=>a.name.localeCompare(b.name)||a.code.localeCompare(b.code));
 const valid=items.filter(x=>x.statistics.status==='AVAILABLE'&&x.statistics.value!==null&&Number.isFinite(Number(x.statistics.value))&&Number(x.statistics.value)>=0);
 const max=Math.max(1,...valid.map(x=>Number(x.statistics.value)));
 const shown=items.slice(page*12,(page+1)*12),statuses=['AVAILABLE','PARTIAL','UNAVAILABLE','SUPPRESSED'] as const;
 return <Panel title="Area comparison and reporting coverage" description="Compare the same indicator and publication across authorised geographic groups." actions={<button className="secondary" aria-expanded={open} onClick={()=>O(!open)}>{open?'Hide comparison':'Compare area values'}</button>}>
 {open&&<div className="space-y-4 p-4"><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{statuses.map(s=><div key={s} className="border-l-2 border-keic-border pl-3"><small className="text-keic-muted">{s.toLowerCase()}</small><strong className="block text-xl tabular-nums">{items.filter(i=>i.statistics.status===s).length}</strong></div>)}</div>
 <p className="text-xs text-keic-muted">Only available values appear in the dot plot; partial, unavailable and suppressed values are not treated as zero. Scale is shared across pages. Institution coverage is separate from performance.</p>
 {shown.length>0&&<><div className="overflow-x-auto"><svg viewBox={'0 0 680 '+(shown.length*38+62)} className="min-w-[560px] w-full" role="img" aria-labelledby={id}><title id={id}>Authorised geographic indicator comparison; available measurements only</title>
 {[0,0.25,0.5,0.75,1].map(f=><g key={f}><line x1={210+f*410} x2={210+f*410} y1="22" y2={shown.length*38+22} stroke="#dce3eb"/><text x={210+f*410} y={shown.length*38+39} textAnchor="middle" fontSize="11" fill="#63758a">{Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(max*f)}</text></g>)}
 {shown.map((x,i)=>{const y=40+i*38,ok=valid.includes(x);return <g key={x.id}><text x="6" y={y+4} fontSize="12" fill="#20365e"><title>{x.name}</title>{x.name.length>28?x.name.slice(0,25)+'…':x.name}</text>{ok?<><line x1="210" x2={210+410*Number(x.statistics.value)/max} y1={y} y2={y} stroke="#168995" strokeWidth="2"/><circle cx={210+410*Number(x.statistics.value)/max} cy={y} r="5" fill="#20365e"><title>{x.name}: {x.statistics.value} {x.statistics.unit}</title></circle></>:<text x="220" y={y+4} fontSize="11" fill="#63758a">{x.statistics.status.toLowerCase()}</text>}</g>})}
 <text x="415" y={shown.length*38+55} textAnchor="middle" fontSize="11" fill="#63758a">{report.total.unit}</text></svg></div>
 <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-keic-muted">Areas {page*12+1}–{page*12+shown.length} of {items.length}</span><div className="flex gap-2"><button className="secondary" disabled={!page} onClick={()=>P(p=>p-1)}>Previous areas</button><button className="secondary" disabled={(page+1)*12>=items.length} onClick={()=>P(p=>p+1)}>Next areas</button></div></div></>}
 <div className="table-scroll"><table><thead><tr><th>Area</th><th>Available value</th><th>Reporting / expected</th><th>Coverage %</th><th>Status</th></tr></thead><tbody>{shown.map(x=><tr key={x.id}><td>{x.name}</td><td className="tabular-nums">{valid.includes(x)?fmt(x.statistics.value):'—'}</td><td>{x.statistics.reportingInstitutions} / {x.statistics.expectedInstitutions}</td><td>{fmt(x.statistics.coveragePercent)}</td><td>{x.statistics.status.toLowerCase()}</td></tr>)}</tbody></table></div>{!items.length&&<p className="text-sm text-keic-muted">No authorised geographic groups to compare.</p>}</div>}
 </Panel>
}
