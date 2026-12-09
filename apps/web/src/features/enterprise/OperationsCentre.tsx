import {useState} from 'react';
import {ArrowRight,ArrowUpRight,AlertCircle,ClipboardList,Database,FileChartColumn,ShieldCheck} from 'lucide-react';
import type {Context,Grant,Query,Priority,Interventions,Freshness,SectionName} from '../../types';
import type {Section} from '../../Sections';
import {sectionNames} from '../../Sections';
import {groupModules,moduleDescriptions} from '../../lib/enterprise-navigation.mjs';
import {scopeLabels,domainLabels} from '../../scope.mjs';
import {workspaceRepository} from '../../lib/api/workspace';
import {useScopedResource} from '../../hooks/useScopedResource';
import {ResourceState} from '../../components/ResourceState';
import {Panel} from '../../components/Panel';
type Props={context:Context;grant:Grant;sections:Section[];q:Query;token:string;onLogout:()=>void;onOpen:(section:Section)=>void;onOverview:()=>void};
function Signal({section,context,q,token,onLogout,onOpen}:{section:SectionName}&Pick<Props,'context'|'q'|'token'|'onLogout'|'onOpen'>){
 const query={rootId:q.rootId,periodId:q.periodId,publicationVersion:q.publicationVersion,domain:q.domain,purpose:q.purpose};
 const resource=useScopedResource(JSON.stringify([context.id,section,query,token]),!!q.periodId&&!!q.publicationVersion,async signal=>{
  const r=await workspaceRepository(token).section(context.id,section,query,signal);
  if(r.synthetic!==true||r.root.id!==q.rootId||r.section!==section)throw Error('Unexpected scope');
  return r.result;
 },onLogout);
 return <article className="panel enterprise-signal"><h3>{sectionNames[section]}</h3>{!q.periodId||!q.publicationVersion?<p className="muted small">Select a period and publication.</p>:!resource.data?<ResourceState error={resource.error} onRetry={resource.reload}/>:section==='priority'?<><strong>{(resource.data as Priority).activeCount}</strong><p>{(resource.data as Priority).overdueCount} overdue cases{(resource.data as Priority).truncated?' · bounded register':''}</p></>:section==='interventions'?<><strong>{(resource.data as Interventions).total.total}</strong><p>{(resource.data as Interventions).total.overdueTasks} overdue tasks</p></>:<><strong>{(resource.data as Freshness).sources.length}</strong><p>Sources in this publication</p></>}<button className="text-button" onClick={()=>onOpen(section)}>Review {sectionNames[section].toLowerCase()} <ArrowRight size={14}/></button></article>;
}
export function OperationsCentre({context,grant,sections,q,token,onLogout,onOpen,onOverview}:Props){
 const [search,setSearch]=useState('');
 const groups=groupModules(sections,search);
 const signals=(['priority','interventions','freshness'] as const).filter(s=>sections.includes(s));
 return <div className="flex flex-col gap-4">
  <section className="panel enterprise-banner"><div><div className="eyebrow">ASSIGNMENT COMMAND CENTRE</div><h2>{scopeLabels[context.root.tier]} operations</h2><p>{context.root.name} · {context.organisationName} · {domainLabels[grant.domain]} · {grant.purpose}</p><p className="small muted">Only modules authorised for the selected assignment and purpose are shown. Counts are scoped to the selected publication.</p></div><button className="secondary" onClick={onOverview}>Open intelligence overview <ArrowUpRight size={16}/></button></section>
  {signals.length>0&&<div className="enterprise-grid">{signals.map(section=><Signal key={section} {...{section,context,q,token,onLogout,onOpen}}/>)}</div>}
  <Panel title="Workspace directory" description="Open a governed workflow without changing your selected assignment." actions={<input className="search" aria-label="Find a module" placeholder="Find a module" value={search} onChange={e=>setSearch(e.target.value)}/>}>
   <div className="p-4 flex flex-col gap-4">{groups.map(g=><section key={g.name}><h3 className="mb-2">{g.name}</h3><div className="enterprise-grid">{g.items.map(id=>{const s=id as Section;const Icon=s==='priority'?AlertCircle:s==='interventions'||s==='qa'||s==='inbox'?ClipboardList:s==='reports'||s==='forecast'||s==='scenarios'?FileChartColumn:s==='administration'||s==='rules'||s==='activity'?ShieldCheck:Database;return <button className="enterprise-module" key={s} onClick={()=>onOpen(s)} aria-label={'Open '+sectionNames[s]+' workspace'}><Icon size={20}/><span><b>{sectionNames[s]}</b><small>{moduleDescriptions[s]}</small></span><ArrowRight size={16}/></button>})}</div></section>)}{!groups.length&&<p className="muted small" role="status">No matching authorised modules.</p>}</div>
  </Panel>
 </div>;
}
