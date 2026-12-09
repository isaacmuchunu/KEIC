import {useState} from 'react';
import {ChartSurface} from '../../components/ChartSurface';
import {Panel} from '../../components/Panel';
import type {GeographicReport} from '../../types';
const fmt=(v:string|null)=>v===null?'—':v;
export function AreaComparison({report}:{report:GeographicReport}){
 const [open,O]=useState(false),[page,P]=useState(0),[mode,M]=useState<'VALUE'|'COVERAGE'>('VALUE');
 const items=[...report.items].sort((a,b)=>a.name.localeCompare(b.name)||a.code.localeCompare(b.code));
 const valid=items.filter(x=>x.statistics.status==='AVAILABLE'&&x.statistics.value!==null&&Number.isFinite(Number(x.statistics.value))&&Number(x.statistics.value)>=0);
 const coverage=mode==='COVERAGE';
 const value=(x:typeof items[number])=>{if(!coverage)return valid.includes(x)?Number(x.statistics.value):null;const raw=x.statistics.coveragePercent;const n=Number(raw);return raw!==null&&raw!==undefined&&Number.isFinite(n)&&n>=0&&n<=100?n:null;};
 const max=coverage?100:Math.max(1,...valid.map(x=>Number(x.statistics.value)));
 const shown=items.slice(page*12,(page+1)*12),statuses=['AVAILABLE','PARTIAL','UNAVAILABLE','SUPPRESSED'] as const;
 return <Panel title="Area comparison and reporting coverage" description="Compare the same indicator and publication across authorised geographic groups." actions={<button className="secondary" aria-expanded={open} onClick={()=>O(!open)}>{open?'Hide comparison':'Compare area values'}</button>}>
 {open&&<div className="space-y-4 p-4"><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{statuses.map(s=><div key={s} className="border-l-2 border-keic-border pl-3"><small className="text-keic-muted">{s.toLowerCase()}</small><strong className="block text-xl tabular-nums">{items.filter(i=>i.statistics.status===s).length}</strong></div>)}</div>
 <div className="flex flex-wrap items-center justify-between gap-3"><label className="field">Comparison measure<select value={mode} onChange={e=>M(e.target.value as 'VALUE'|'COVERAGE')}><option value="VALUE">Indicator values</option><option value="COVERAGE">Institution reporting coverage</option></select></label><p className="max-w-xl text-xs text-keic-muted">{coverage?'Reporting coverage is not indicator performance or measurement-cell completeness. Missing coverage remains unknown.':'Only available values appear in the dot plot; partial, unavailable and suppressed values are not treated as zero. Scale is shared across pages.'}</p></div>
 {shown.length>0&&<><ChartSurface height={Math.max(230,shown.length*34+75)} label={coverage?'Authorised geographic reporting coverage; observed percentages only':'Authorised geographic indicator comparison; available measurements only'} option={{
  grid:{left:140,right:32,top:20,bottom:48},xAxis:{type:'value',min:0,max:coverage?100:Math.ceil(max*1.05),name:coverage?'Reporting coverage (%)':report.total.unit,nameLocation:'middle',nameGap:30,splitLine:{lineStyle:{color:'#dce3eb'}},axisLabel:{color:'#596771'}},yAxis:{type:'category',inverse:true,data:shown.map(x=>x.name),axisLabel:{width:126,overflow:'truncate',color:'#20365e'}},tooltip:{trigger:'item'},series:[{type:'scatter',symbolSize:10,itemStyle:{color:'#168995'},data:shown.flatMap((x,i)=>{const v=value(x);return v===null?[]:[[v,i]]})}]
 }}/>
 <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-keic-muted">Areas {page*12+1}–{page*12+shown.length} of {items.length}</span><div className="flex gap-2"><button className="secondary" disabled={!page} onClick={()=>P(p=>p-1)}>Previous areas</button><button className="secondary" disabled={(page+1)*12>=items.length} onClick={()=>P(p=>p+1)}>Next areas</button></div></div></>}
 <div className="table-scroll"><table><thead><tr><th>Area</th><th>Available value</th><th>Reporting / expected</th><th>Coverage %</th><th>Status</th></tr></thead><tbody>{shown.map(x=><tr key={x.id}><td>{x.name}</td><td className="tabular-nums">{valid.includes(x)?fmt(x.statistics.value):'—'}</td><td>{x.statistics.reportingInstitutions} / {x.statistics.expectedInstitutions}</td><td>{fmt(x.statistics.coveragePercent)}</td><td>{x.statistics.status.toLowerCase()}</td></tr>)}</tbody></table></div>{!items.length&&<p className="text-sm text-keic-muted">No authorised geographic groups to compare.</p>}</div>}
 </Panel>
}
