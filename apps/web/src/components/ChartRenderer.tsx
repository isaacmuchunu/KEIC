import {useEffect,useRef,useState} from 'react';
import {init,use,type EChartsCoreOption,type EChartsType} from 'echarts/core';
import {LineChart,ScatterChart,BarChart,BoxplotChart} from 'echarts/charts';
import {GridComponent,TooltipComponent,LegendComponent,AriaComponent} from 'echarts/components';
import {CanvasRenderer} from 'echarts/renderers';
use([LineChart,ScatterChart,BarChart,BoxplotChart,GridComponent,TooltipComponent,LegendComponent,AriaComponent,CanvasRenderer]);
export default function ChartRenderer({label,option,height}:{label:string;option:EChartsCoreOption;height:number}){
 const node=useRef<HTMLDivElement>(null),chart=useRef<EChartsType|null>(null),[failed,F]=useState(false);
 useEffect(()=>{if(!node.current)return;let observer:ResizeObserver|undefined;
  try{const instance=init(node.current,undefined,{renderer:'canvas',devicePixelRatio:Math.min(window.devicePixelRatio||1,2)});chart.current=instance;observer=new ResizeObserver(()=>instance.resize());observer.observe(node.current);}catch{F(true);}
  return ()=>{observer?.disconnect();chart.current?.dispose();chart.current=null;};
 },[]);
 useEffect(()=>{try{chart.current?.setOption({...option,animation:false,aria:{enabled:false},tooltip:{...(option.tooltip??{}),renderMode:'richText',confine:true}},{notMerge:true});}catch{F(true);}},[option]);
 return <div role="img" aria-label={label} className="w-full" style={{height}}><div ref={node} aria-hidden="true" className="h-full w-full"/>{failed&&<span className="sr-only">Chart unavailable; consult the data table.</span>}</div>
}
