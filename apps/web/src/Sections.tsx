import {DataWorkspace} from './features/data/DataWorkspace';
import {RiskWorkspace} from './features/risk/RiskWorkspace';
import {InterventionWorkspace} from './features/interventions/InterventionWorkspace';
import {FreshnessRegister} from './features/freshness/FreshnessRegister';
import {ResourceState} from './components/ResourceState';
import {useScopedResource} from './hooks/useScopedResource';
import {workspaceRepository} from './lib/api/workspace';
import type {Context,Grant,Query,Priority,Interventions,Freshness,SectionName} from './types';
export type Section=SectionName|'data';
export const sectionNames:Record<Section,string>={priority:'Early warnings',interventions:'Interventions',freshness:'Data freshness',data:'Data governance'};
export function allowedSections(context:Context,grant:Grant|undefined){
 if(!grant)return [];
 const direct=context.root.tier==='INSTITUTION';
 return (['priority','interventions','freshness','data'] as Section[]).filter(s=>grant.permissions.includes(
  s==='priority'?(direct?'risk:case:read':'risk:case:geographic:read'):
  s==='interventions'?(direct?'intervention:read':'intervention:geographic:read'):s==='data'?'import:read':'source:read'));
}
export function SectionView({section,context,grant,q,token,onLogout}:{section:Section;context:Context;grant:Grant;q:Query;token:string;onLogout:()=>void}){
 const query={rootId:q.rootId,periodId:q.periodId,publicationVersion:q.publicationVersion,domain:q.domain,purpose:q.purpose};
 const key=JSON.stringify([context.id,section,query,token]);
 const allowed=allowedSections(context,grant).includes(section);
 const ready=allowed&&section!=='data'&&!!q.periodId&&!!q.publicationVersion;
 const resource=useScopedResource(key,ready,async signal=>{
  const r=await workspaceRepository(token).section(context.id,section as SectionName,query,signal);
  if(r.section!==section||r.root.id!==q.rootId||r.synthetic!==true)throw Error('Unexpected workspace response');
  return r;
 },onLogout);
 if(!allowed)return <div className="panel empty">This assignment has no access to this workspace.</div>;
 if(section==='data')return <DataWorkspace key={JSON.stringify([context.id,q.rootId,q.periodId,q.domain,q.purpose,token])} assignmentId={context.id} q={{rootId:q.rootId,periodId:q.periodId,domain:q.domain,purpose:q.purpose}} token={token} onLogout={onLogout}/>;
 if(!ready)return <div className="panel empty">Select a reporting period and publication.</div>;
 const r=resource.data;
 if(!r)return <ResourceState error={resource.error} onRetry={resource.reload}/>;
 if(section==='priority')return <RiskWorkspace key={key} data={r.result as Priority} assignmentId={context.id} q={query} token={token} onLogout={onLogout} onRefresh={resource.reload}/>;
 if(section==='interventions')return <InterventionWorkspace key={key} data={r.result as Interventions} assignmentId={context.id} q={query} token={token} onLogout={onLogout} onRefresh={resource.reload}/>;
 return <FreshnessRegister data={r.result as Freshness}/>;
}
