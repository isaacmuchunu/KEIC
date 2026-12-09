import {lazy,Suspense} from 'react';
import type {EChartsCoreOption} from 'echarts/core';
const ChartRenderer=lazy(()=>import('./ChartRenderer'));
export type {EChartsCoreOption};
export function ChartSurface({label,option,height=300}:{label:string;option:EChartsCoreOption;height?:number}){
 // Charts are supplementary. The caller must retain the exact authorised data table.
 return <div className="min-w-0 overflow-x-auto"><div className="min-w-[300px] w-full"><Suspense fallback={<div role="status" className="p-4 text-xs text-keic-muted">Loading chart; the data table remains available.</div>}><ChartRenderer label={label} option={option} height={height}/></Suspense></div></div>
}
