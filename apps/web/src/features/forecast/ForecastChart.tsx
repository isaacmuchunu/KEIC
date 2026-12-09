import {useId} from 'react';
import {Panel} from '../../components/Panel';
import type {ForecastResult} from './types';
const fmt=(n:number)=>new Intl.NumberFormat('en-KE',{maximumFractionDigits:2}).format(n);
export function ForecastChart({data:d}:{data:ForecastResult}){
 const id=useId(),p=d.projection,obs=d.observations;
 const vals=[...obs.map(o=>o.value),...(p?[p.lower,p.upper]:[])],top=Math.max(1,...vals)*1.08,bottom=0,span=top-bottom;
 const x=(i:number)=>66+i*620/Math.max(1,obs.length-1+(p?1:0)),y=(v:number)=>226-(v-bottom)*186/span;
 const line=obs.map((o,i)=>x(i)+','+y(o.value)).join(' ');
 const last=obs.at(-1)!;
 return <Panel title="Matched-term historical series" description={'Term '+d.term+' · '+d.unit+' · '+d.reportingInstitutions+' reporting institutions'}>
 <div className="p-4"><div className="mb-3 flex flex-wrap gap-4 text-xs text-keic-muted"><span className="flex items-center gap-2"><span className="h-0.5 w-5 bg-keic-navy"/> Observed</span>{p&&<><span className="flex items-center gap-2"><span className="w-5 border-t-2 border-dashed border-keic-teal"/> Projection</span><span>Vertical range: maximum absolute holdout error</span></>}</div>
 <svg viewBox="0 0 720 270" role="img" aria-labelledby={id} className="h-auto w-full"><title id={id}>Historical values and {p?'exploratory one-year-ahead estimate with uncalibrated error range':'no eligible projection'}</title>
 {Array.from({length:5},(_,i)=>top*i/4).map((v,i)=><g key={i}><line x1="66" x2="686" y1={y(v)} y2={y(v)} stroke="currentColor" className="text-keic-border"/><text x="58" y={y(v)+4} textAnchor="end" fontSize="10" className="fill-keic-muted">{Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(v)}</text></g>)}
 <polyline points={line} fill="none" stroke="#20365e" strokeWidth="2.4" strokeLinejoin="round"/>
 {obs.map((o,i)=><g key={o.year}><circle cx={x(i)} cy={y(o.value)} r="3.4" fill="#20365e"><title>{o.year}: {fmt(o.value)}</title></circle>{(i%2===0||i===obs.length-1)&&<text x={x(i)} y="247" fontSize="10" textAnchor="middle" className="fill-keic-muted">{o.year}</text>}</g>)}
 {p&&<g><line x1={x(obs.length)} x2={x(obs.length)} y1={y(p.lower)} y2={y(p.upper)} stroke="#168995" strokeWidth="8" opacity=".25"/><line x1={x(obs.length-1)} y1={y(last.value)} x2={x(obs.length)} y2={y(p.estimate)} stroke="#168995" strokeWidth="2.5" strokeDasharray="5 4"/><circle cx={x(obs.length)} cy={y(p.estimate)} r="4" fill="#168995"/><text x={x(obs.length)} y="247" fontSize="10" textAnchor="middle" className="fill-keic-teal">{p.year}</text></g>}
 </svg><details className="mt-3"><summary className="cursor-pointer text-sm font-medium text-keic-navy">Accessible historical data table</summary><div className="table-scroll"><table><thead><tr><th>Year</th><th>Observed value</th><th>Contributing facts</th></tr></thead><tbody>{obs.map(o=><tr key={o.year}><td>{o.year}</td><td className="tabular-nums">{fmt(o.value)}</td><td>{o.factCount}</td></tr>)}</tbody></table></div></details></div></Panel>
}
