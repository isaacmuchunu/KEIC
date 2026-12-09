import {ChartSurface} from '../../components/ChartSurface';
import type {ReportRow} from './types';
export function EnrolmentProfileChart({rows}:{rows:ReportRow[]}){
 const groups=[...new Set(rows.map(r=>r.code.split('|')[0]))];
 return <div className="p-4"><ChartSurface label="Approved-scope enrolment breakdown by grade or SNE stage and reported sex" height={Math.max(260,groups.length*48+90)} option={{grid:{left:125,right:30,top:55,bottom:48},legend:{top:8},tooltip:{trigger:'axis',axisPointer:{type:'shadow'}},xAxis:{type:'value',min:0,name:'Reported learners',nameLocation:'middle',nameGap:30},yAxis:{type:'category',inverse:true,data:groups.map(g=>g.replace(/^SNE_/,'').replaceAll('_',' ')),axisLabel:{width:110,overflow:'truncate'}},series:[['M','Boys / male','#20365e'],['F','Girls / female','#168995'],['UNKNOWN','Unknown sex','#8896a5']].map(([sex,name,color])=>({type:'bar',stack:'reported',name,itemStyle:{color},data:groups.map(g=>{const row=rows.find(r=>r.code===g+'|'+sex);return row&&Number.isFinite(Number(row.value))?Number(row.value):null})}))}}/></div>
}
