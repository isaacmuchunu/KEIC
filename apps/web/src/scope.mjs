export const scopeLabels={NATIONAL:'National',REGION:'Regional',COUNTY:'County',SUBCOUNTY:'Sub-county',INSTITUTION:'Institution'};
export const domainLabels={LEARNERS:'Learners',WORKFORCE:'Workforce',LEARNING:'Learning & CBE',INFRASTRUCTURE:'Infrastructure',ICT:'ICT & DLP'};
export function grantKey(g){return JSON.stringify([g.domain,g.purpose]);}
export function grantFor(context,key){return context.grants.find(g=>grantKey(g)===key);}
export function initialGrant(context){return context.grants.find(g=>g.domain==='LEARNERS')??context.grants[0];}
export function metricChoices(metrics,grant){return metrics.filter(m=>m.domain===grant.domain);}
export function firstMetric(metrics,grant){const list=metricChoices(metrics,grant);return list.find(m=>!(m.requiredDimensions??[]).length)??list[0];}
export function drillAllowed(report,id){return report?.kind==='GEOGRAPHIC'&&report.items.some(i=>i.id===id&&(i.drillable||i.tier==='INSTITUTION'));}
export function queryKey(contextId,q){return JSON.stringify([contextId,q.rootId,q.periodId,q.publicationVersion,q.domain,q.purpose,q.metric,q.dimensions,q.geometryMode??'FULL']);}
export function visibleReport(state,key){return state?.key===key?state.report:null;}
export function mapFeatures(report){if(report?.kind!=='GEOGRAPHIC')return {type:'FeatureCollection',features:[]};const ids=new Set(report.items.filter(i=>i.tier!=='INSTITUTION').map(i=>i.id));return {type:'FeatureCollection',features:report.geometry.features.filter(f=>ids.has(f.properties.id))};}
