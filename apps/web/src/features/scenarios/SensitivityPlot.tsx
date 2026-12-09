import {useId} from 'react';
import {Panel} from '../../components/Panel';
import {kes,number} from './format';
import type {Comparison} from './types';
export function SensitivityPlot({data}:{data:Comparison}){
 const id=useId();if(data.baseline.deficit===null)return null;
 const pts=data.alternatives.flatMap((a,i)=>[{name:a.name,case:'Base',n:i+1,e:a.normal},{name:a.name,case:'Stress',n:i+1,e:a.stress}]);
 const maxCost=Math.max(1,...pts.map(p=>Number(p.e.costKes))),maxDeficit=Math.max(1,...pts.map(p=>p.e.deficit??0));
 const x=(v:number)=>65+v/maxCost*555,y=(v:number)=>240-v/maxDeficit*185;
 const compact=(v:number)=>Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(v);
 return <Panel title="Cost–shortage trade-off" description="Each alternative has a base and adverse case. Lower cost and lower shortage are separate objectives."><div className="p-4 space-y-3">
 <div className="overflow-x-auto"><svg viewBox="0 0 680 284" className="min-w-[560px] w-full" role="img" aria-labelledby={id}><title id={id}>Scenario cost and residual deficit, with stress and base case positions</title>
 {[0,.25,.5,.75,1].map(f=><g key={f}><line x1="65" x2="620" y1={y(f*maxDeficit)} y2={y(f*maxDeficit)} stroke="#dce3eb"/><text x="58" y={y(f*maxDeficit)+4} textAnchor="end" fontSize="11" fill="#63758a">{compact(f*maxDeficit)}</text><text x={x(f*maxCost)} y="258" textAnchor="middle" fontSize="11" fill="#63758a">{compact(f*maxCost)}</text></g>)}
 <text x="65" y="26" fontSize="11" fill="#63758a">Residual local shortage (units)</text><text x="342" y="278" textAnchor="middle" fontSize="11" fill="#63758a">Assumed cost (KES)</text>
 {data.alternatives.map((a,i)=><line key={i} x1={x(Number(a.normal.costKes))} x2={x(Number(a.stress.costKes))} y1={y(a.normal.deficit??0)} y2={y(a.stress.deficit??0)} stroke="#94a3b8" strokeDasharray="4 3"/>)}
 {pts.map(p=><g key={p.n+'-'+p.case}><circle cx={x(Number(p.e.costKes))} cy={y(p.e.deficit??0)} r={p.case==='Base'?5:8} fill={p.case==='Base'?'#20365e':'none'} stroke={p.e.feasible?'#168995':'#a13a33'} strokeWidth="2"><title>{p.name} {p.case}: {kes(p.e.costKes)}, shortage {number(p.e.deficit)}, {p.e.feasible?'within constraints':'infeasible'}</title></circle><text x={x(Number(p.e.costKes))+10} y={y(p.e.deficit??0)-8} fontSize="10" fill="#20365e">{p.n}{p.case==='Base'?'B':'S'}</text></g>)}</svg></div>
 <p className="text-xs text-keic-muted">B = base, S = stress. Red outlines indicate constraint violations. Overlapping points remain distinguishable in the table; no preferred alternative is selected.</p>
 <div className="table-scroll"><table><thead><tr><th>Alternative / case</th><th>Cost</th><th>Local deficit</th><th>Constraints</th></tr></thead><tbody>{pts.map(p=><tr key={p.n+'-'+p.case}><td>{p.n} · {p.name} · {p.case}</td><td>{kes(p.e.costKes)}</td><td>{number(p.e.deficit)}</td><td>{p.e.feasible?'Within constraints':'Infeasible'}</td></tr>)}</tbody></table></div></div></Panel>
}
