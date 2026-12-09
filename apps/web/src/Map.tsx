import {useEffect,useRef,useState} from 'react';
import maplibregl,{type Map as MapInstance,type ExpressionSpecification} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type {GeographicReport} from './types';
import {mapFeatures} from './scope.mjs';
const palette=['#d7e8ec','#a8d3d8','#6cabb8','#347e99','#254970'];
export function colour(value:string|null,breaks:string[]){if(value===null||!Number.isFinite(Number(value)))return '#c5cdd7';const b=breaks.map(Number);if(!b.length)return palette[2];if(b.length===1)return palette[2];let i=0;while(i<b.length-1&&Number(value)>=b[i+1])i++;return palette[Math.round(i*4/Math.max(1,b.length-1))];}
export function ScopeMap({report,onDrill}:{report:GeographicReport;onDrill:(id:string)=>void}){
 const container=useRef<HTMLDivElement>(null),callback=useRef(onDrill);callback.current=onDrill;
 const [failed,setFailed]=useState(false);
 const features=mapFeatures(report),root=report.rootGeometry?.properties.id===report.root.id?report.rootGeometry:null;
 const has=features.features.length>0||!!root;
 useEffect(()=>{
  setFailed(false);if(!container.current||!has)return;
  let map:MapInstance|undefined;let disposed=false;
  try{
   const source={type:'FeatureCollection' as const,features:features.features.map(f=>({...f,properties:{...f.properties,fill:colour(f.properties.value??null,report.legend.breaks)}}))};
   const boundary={type:'FeatureCollection' as const,features:root?[root]:[]};
   // No world basemap or tiles: the only geometry is the authorised API response.
   map=new maplibregl.Map({container:container.current,style:{version:8,sources:{areas:{type:'geojson',data:source},root:{type:'geojson',data:boundary}},layers:[{id:'canvas',type:'background',paint:{'background-color':'#eef3f7'}},{id:'root-fill',type:'fill',source:'root',paint:{'fill-color':'#dbe7ed','fill-opacity':.55}},{id:'area-fill',type:'fill',source:'areas',paint:{'fill-color':['get','fill'] as ExpressionSpecification,'fill-opacity':.96}},{id:'area-line',type:'line',source:'areas',paint:{'line-color':'#ffffff','line-width':1.25}},{id:'root-line',type:'line',source:'root',paint:{'line-color':'#20365e','line-width':2,'line-dasharray':[3,2]}}]},center:[37,0],zoom:4,attributionControl:false,renderWorldCopies:false,dragRotate:false,pitchWithRotate:false});
   map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
   map.on('load',()=>{
    if(!map||disposed)return;
    const bounds=new maplibregl.LngLatBounds();
    const extend=(v:unknown)=>{if(!Array.isArray(v))return;if(v.length===2&&typeof v[0]==='number'&&typeof v[1]==='number')bounds.extend([v[0],v[1]]);else v.forEach(extend);};
    [...source.features,...boundary.features].forEach(f=>extend(f.geometry.coordinates));
    if(!bounds.isEmpty()){map.fitBounds(bounds,{padding:32,maxZoom:13,duration:0});}
    map.on('click','area-fill',e=>{const id=e.features?.[0]?.properties.id;if(typeof id==='string')callback.current(id);});
    const popup=new maplibregl.Popup({closeButton:false,closeOnClick:false,offset:12});
    map.on('mousemove','area-fill',e=>{
     if(!map)return;const f=e.features?.[0];if(!f)return;map.getCanvas().style.cursor='pointer';
     const item=report.items.find(i=>i.id===f.properties.id);if(!item)return;
     const node=document.createElement('div');const title=document.createElement('strong');title.textContent=item.name;const detail=document.createElement('div');detail.textContent=item.statistics.value===null?'No data':Number(item.statistics.value).toLocaleString('en-KE',{maximumFractionDigits:2})+(item.statistics.unit==='percent'?'%':'')+' · '+item.statistics.status.toLowerCase();
     node.append(title,detail);popup.setLngLat(e.lngLat).setDOMContent(node).addTo(map);
    });
    map.on('mouseleave','area-fill',()=>{if(map)map.getCanvas().style.cursor='';popup.remove()});
   });
   map.on('error',()=>{if(!disposed)setFailed(true)});
  }catch{setFailed(true);}
  return()=>{disposed=true;map?.remove()};
 // Report identity changes only after a fresh authorised fetch.
 },[report,has]);
 return <div className="map-shell" data-testid="scope-map" data-root-id={report.root.id} data-feature-count={features.features.length}><div className="map-toolbar"><span className="map-tag">{report.root.name} · {report.groupBy.toLowerCase()}</span><span>{report.geometryCoverage.available}/{report.geometryCoverage.expected} child boundaries</span></div>
 {has?<div className="map-stage"><div ref={container} className="map-canvas" aria-label={'Map of '+report.root.name}/>{failed&&<div className="map-message overlay">Map rendering unavailable. Use the geographic register below.</div>}</div>:<div className="map-stage map-message"><strong>No verified or eligible geometry loaded</strong><span>Only boundaries authorised for this workspace can appear. Explore the geographic register below.</span></div>}
 {root?.properties.proxy&&<div className="map-note">Root outline is a provisional cartographic proxy.</div>}
 {features.features.some(f=>f.properties.proxy)&&<div className="map-note">Some child boundaries are provisional proxies.</div>}
 <div className="map-legend"><div className="legend-strip">{palette.map(c=><span key={c} style={{background:c}}/>)}</div><div className="legend-labels"><span>{report.legend.breaks[0]??'Lower'} {report.legend.unit==='percent'?'%':''}</span><span>{report.legend.breaks.at(-1)??'Higher'} {report.legend.unit==='percent'?'%':''}</span></div><div className="map-note"><i className="swatch"/> No data · Descriptive scale, not risk thresholds</div></div>
 </div>
}
