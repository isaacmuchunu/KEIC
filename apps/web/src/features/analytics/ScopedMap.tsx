import {lazy,Suspense} from 'react';
import type {GeographicReport} from '../../types';
const Map=lazy(()=>import('../../Map').then(m=>({default:m.ScopeMap})));
export function ScopedMap({report,onDrill}:{report:GeographicReport;onDrill:(id:string)=>void}){
 if(report.geometryMode==='NONE')return <div className="flex min-h-40 flex-col justify-center gap-2 border-b border-keic-border bg-keic-canvas p-5 text-center text-sm"><strong className="text-keic-navy">Table-only mode</strong><p className="text-keic-muted">No boundary geometry was requested. Use the authorised geographic register to explore areas.</p></div>;
 return <Suspense fallback={<div className="loading" role="status">Loading map renderer…</div>}><Map report={report} onDrill={onDrill}/></Suspense>;
}
