import {ModelRegistryWorkspace} from './features/models/ModelRegistryWorkspace';
import {PolicyWorkspace} from './features/policy/PolicyWorkspace';
import {ResearchWorkspace} from './features/research/ResearchWorkspace';
import {SeismographWorkspace} from './features/seismograph/SeismographWorkspace';
import {SchoolGenomeWorkspace} from './features/genome/SchoolGenomeWorkspace';
import {InclusionWorkspace} from './features/inclusion/InclusionWorkspace';
import {PathwayWorkspace} from './features/pathways/PathwayWorkspace';
import {AdvancedWorkspace} from './features/advanced/AdvancedWorkspace';
import type {Period} from './types';
import {ScenarioWorkspace} from './features/scenarios/ScenarioWorkspace';
import {ModelWorkspace} from './features/models/ModelWorkspace';
import {ForecastWorkspace} from './features/forecast/ForecastWorkspace';
import {ReportingWorkspace} from './features/reporting/ReportingWorkspace';
import {QaWorkspace} from './features/qa/QaWorkspace';
import {AdministrationView} from './features/administration/AdministrationView';
import {ActivityView} from './features/administration/ActivityView';
import {RuleWorkspace} from './features/rules/RuleWorkspace';
import {InboxView} from './features/rules/InboxView';
import {DataWorkspace} from './features/data/DataWorkspace';
import {RiskWorkspace} from './features/risk/RiskWorkspace';
import {InterventionWorkspace} from './features/interventions/InterventionWorkspace';
import {FreshnessRegister} from './features/freshness/FreshnessRegister';
import {ResourceState} from './components/ResourceState';
import {useScopedResource} from './hooks/useScopedResource';
import {workspaceRepository} from './lib/api/workspace';
import type {Context,Grant,Query,Priority,Interventions,Freshness,SectionName} from './types';
export type Section=SectionName|'modelRegistry'|'policy'|'seismograph'|'research'|'genome'|'inclusion'|'pathways'|'advanced'|'data'|'rules'|'inbox'|'administration'|'activity'|'qa'|'reports'|'forecast'|'scenarios'|'models';
export const sectionNames:Record<Section,string>={modelRegistry:'Model registry',policy:'Policy simulation',seismograph:'Knowledge Seismograph',research:'Research assistant',genome:'SchoolGenome',inclusion:'Inclusive education',pathways:'CBE pathways',advanced:'Advanced intelligence',priority:'Early warnings',interventions:'Interventions',freshness:'Data freshness',data:'Data governance',rules:'Risk rules',inbox:'Notifications',administration:'Administration',activity:'My activity',qa:'Quality assurance',reports:'Reports',forecast:'Forecasting',scenarios:'Scenario planning',models:'Model governance'};
export function allowedSections(context:Context,grant:Grant|undefined){
 if(!grant)return [];
 const direct=context.root.tier==='INSTITUTION';
 return (['policy','seismograph','research','genome','inclusion','pathways','advanced','priority','interventions','freshness','data',...(direct?['rules','inbox']:[]),'administration','activity','reports','forecast','scenarios','models','modelRegistry',...(context.organisation==='DEMO-MOE'?['qa']:[])] as Section[]).filter(s=>s==='policy'?grant.domain==='LEARNERS'&&(['LEARNERS','WORKFORCE','INFRASTRUCTURE'] as const).every(domain=>context.grants.some(g=>g.domain===domain&&g.purpose===grant.purpose&&['scenario:read',direct?'indicator:read':'indicator:geographic:read',...(direct?[]:['scenario:institution:read']),...(domain==='LEARNERS'?[]:['scenario:optimise'])].every(p=>g.permissions.includes(p)))):s==='seismograph'?grant.domain==='LEARNING'&&grant.permissions.includes(direct?'indicator:read':'indicator:geographic:read'):s==='research'||s==='genome'?grant.permissions.includes(direct?'indicator:read':'indicator:geographic:read'):s==='inclusion'?grant.domain!=='LEARNING'&&grant.permissions.includes(direct?'indicator:read':'indicator:geographic:read'):s==='pathways'?grant.domain==='LEARNERS'&&grant.permissions.includes(direct?'indicator:read':'indicator:geographic:read'):s==='advanced'?grant.permissions.includes(direct?'indicator:read':'indicator:geographic:read'):s==='models'||s==='modelRegistry'?grant.permissions.includes('model:read')&&grant.permissions.includes('forecast:read')&&grant.permissions.includes(direct?'indicator:read':'indicator:geographic:read'):s==='scenarios'?grant.permissions.includes('scenario:read')&&grant.permissions.includes(direct?'indicator:read':'indicator:geographic:read')&&(direct||grant.permissions.includes('scenario:institution:read')):s==='activity'||(s==='administration'?['registry:read','academic:read','source:read','admin:registry','admin:assign','admin:source'].some(p=>grant.permissions.includes(p)):grant.permissions.includes(
  s==='priority'?(direct?'risk:case:read':'risk:case:geographic:read'):
  s==='interventions'?(direct?'intervention:read':'intervention:geographic:read'):s==='forecast'?'forecast:read':s==='reports'?'report:read':s==='qa'?'qa:read':s==='data'?'import:read':s==='rules'?'risk:rule:read':s==='inbox'?'risk:case:read':'source:read')));
}
export function SectionView({section,context,grant,q,token,periods,onLogout}:{section:Section;context:Context;grant:Grant;q:Query;token:string;periods:Period[];onLogout:()=>void}){
 const query={rootId:q.rootId,periodId:q.periodId,publicationVersion:q.publicationVersion,domain:q.domain,purpose:q.purpose};
 const key=JSON.stringify([context.id,section,query,token]);
 const allowed=allowedSections(context,grant).includes(section);
 const ready=allowed&&!['policy','seismograph','research','genome','inclusion','pathways','advanced','data','rules','inbox','administration','activity','qa','reports','forecast','scenarios','models','modelRegistry'].includes(section)&&!!q.periodId&&!!q.publicationVersion;
 const resource=useScopedResource(key,ready,async signal=>{
  const r=await workspaceRepository(token).section(context.id,section as SectionName,query,signal);
  if(r.section!==section||r.root.id!==q.rootId||r.synthetic!==true)throw Error('Unexpected workspace response');
  return r;
 },onLogout);
 if(!allowed)return <div className="panel empty">This assignment has no access to this workspace.</div>;
 const scope={rootId:q.rootId,periodId:q.periodId,domain:q.domain,purpose:q.purpose};
 if(section==='administration'||section==='activity'){const Component=section==='administration'?AdministrationView:ActivityView;return <Component key={key} assignmentId={context.id} q={{...scope,rootId:context.root.id}} token={token} onLogout={onLogout}/>;}
 if(section==='modelRegistry')return <ModelRegistryWorkspace key={key} assignmentId={context.id} q={q} token={token} onLogout={onLogout}/>;
 if(section==='policy')return <PolicyWorkspace key={key} assignmentId={context.id} q={q} token={token} onLogout={onLogout}/>;
 if(section==='seismograph')return <SeismographWorkspace key={key} assignmentId={context.id} q={q} token={token} periods={periods} onLogout={onLogout}/>;
 if(section==='research')return <ResearchWorkspace key={key} assignmentId={context.id} q={q} token={token} periods={periods} onLogout={onLogout}/>;
 if(section==='genome')return <SchoolGenomeWorkspace key={key} context={context} q={q} token={token} onLogout={onLogout}/>;
 if(section==='inclusion')return <InclusionWorkspace key={JSON.stringify([context.id,scope,q.publicationVersion,token])} assignmentId={context.id} q={q} token={token} canPlan={grant.permissions.includes('scenario:optimise')&&(context.root.tier==='INSTITUTION'||grant.permissions.includes('scenario:institution:read'))} onLogout={onLogout}/>;
 if(section==='pathways')return <PathwayWorkspace key={JSON.stringify([context.id,scope,q.publicationVersion,token])} assignmentId={context.id} q={q} token={token} periods={periods} onLogout={onLogout}/>;
 if(section==='advanced')return <AdvancedWorkspace key={JSON.stringify([context.id,scope,q.publicationVersion,token])} assignmentId={context.id} q={q} token={token} periods={periods} onLogout={onLogout}/>;
 if(section==='scenarios')return <ScenarioWorkspace canOptimise={grant.permissions.includes('scenario:optimise')} key={JSON.stringify([context.id,q,token])} assignmentId={context.id} q={q} token={token} onLogout={onLogout}/>;
 if(section==='models')return <ModelWorkspace key={JSON.stringify([context.id,scope,token])} assignmentId={context.id} q={q} token={token} onLogout={onLogout}/>;
 if(section==='forecast')return <ForecastWorkspace canRegister={grant.permissions.includes('model:read')&&grant.permissions.includes('model:draft')} key={JSON.stringify([context.id,scope,token])} assignmentId={context.id} q={q} token={token} onLogout={onLogout}/>;
 if(section==='reports')return <ReportingWorkspace key={JSON.stringify([context.id,scope,token])} assignmentId={context.id} q={q} token={token} onLogout={onLogout}/>;
 if(section==='qa')return <QaWorkspace key={JSON.stringify([context.id,scope,token])} assignmentId={context.id} q={scope} token={token} onLogout={onLogout}/>;
 if(section==='rules')return <RuleWorkspace key={key} assignmentId={context.id} q={scope} token={token} onLogout={onLogout}/>;
 if(section==='inbox')return <InboxView key={key} assignmentId={context.id} q={scope} token={token} onLogout={onLogout}/>;
 if(section==='data')return <DataWorkspace key={JSON.stringify([context.id,q.rootId,q.periodId,q.domain,q.purpose,token])} assignmentId={context.id} q={{rootId:q.rootId,periodId:q.periodId,domain:q.domain,purpose:q.purpose}} token={token} onLogout={onLogout}/>;
 if(!ready)return <div className="panel empty">Select a reporting period and publication.</div>;
 const r=resource.data;
 if(!r)return <ResourceState error={resource.error} onRetry={resource.reload}/>;
 if(section==='priority')return <RiskWorkspace key={key} data={r.result as Priority} assignmentId={context.id} q={query} token={token} onLogout={onLogout} onRefresh={resource.reload}/>;
 if(section==='interventions')return <InterventionWorkspace key={key} data={r.result as Interventions} assignmentId={context.id} q={query} token={token} onLogout={onLogout} onRefresh={resource.reload}/>;
 return <FreshnessRegister data={r.result as Freshness}/>;
}
