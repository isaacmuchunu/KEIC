import {School} from 'lucide-react';
import {api,params} from '../../lib/api/http';
import {useScopedResource} from '../../hooks/useScopedResource';
import {ResourceState} from '../../components/ResourceState';
import {gradesByLevel,levelLabels} from '../../lib/education-levels';
import type {Context,Grant,Query,Area} from '../../types';
interface Identity{school:{id:string;name:string;code:string;levels:string[]};synthetic:boolean}
export function InstitutionIdentity({context,grant,q,school,token,onLogout}:{context:Context;grant:Grant;q:Query;school:Area;token:string;onLogout:()=>void}){
 const query={rootId:context.root.id,periodId:q.periodId,domain:q.domain,purpose:q.purpose};
 const enabled=grant.permissions.includes('registry:read')&&!!q.periodId;
 const resource=useScopedResource(JSON.stringify([context.id,school.id,query,token]),enabled,async signal=>{
  const r=await api<Identity>(token,'/workspace/'+encodeURIComponent(context.id)+'/institutions/'+encodeURIComponent(school.id)+'/identity?'+params(query),signal);
  if(r.synthetic!==true||r.school.id!==school.id||!Array.isArray(r.school.levels))throw Error('Unexpected institution');
  return r.school;
 },onLogout);
 if(!enabled)return null;
 return <section className="panel mt-4"><div className="panel-heading"><div><h2><School size={18}/> Digital school identity</h2><p>Registered education levels for the selected academic period</p></div></div>{!resource.data?<ResourceState error={resource.error} onRetry={resource.reload}/>:<div className="p-4"><h3>{resource.data.name}</h3><p className="small muted">{resource.data.code}</p><div className="enterprise-grid mt-3">{resource.data.levels.map(l=><div key={l} className="enterprise-level"><strong>{levelLabels[l]??l}</strong><div className="flex flex-wrap gap-1 mt-2">{(gradesByLevel[l]??[]).map(g=><span className="enterprise-grade" key={g.code}>{g.name}</span>)}</div></div>)}</div>{!resource.data.levels.length&&<p className="muted small">No stable offered-level registration for this period.</p>}<p className="muted small mt-3">Curriculum stages are reference classifications, not evidence that every grade has enrolled learners.</p></div>}</section>;
}
