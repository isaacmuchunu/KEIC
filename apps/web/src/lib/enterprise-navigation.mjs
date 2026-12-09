// Presentation metadata only; the server and allowedSections remain the authority.
export const groups=[
 {name:'Decision support',items:['priority','interventions','qa','inbox']},
 {name:'Data and intelligence',items:['policy','seismograph','research','genome','inclusion','pathways','advanced','freshness','data','reports','forecast','scenarios','models','modelRegistry']},
 {name:'Administration',items:['rules','administration','activity']}
];
export const moduleDescriptions={
 modelRegistry:'Register versioned model cards, review assurance evidence, monitor revisions and retire reviewed versions.',
 policy:'Compare multi-year investment portfolios, budget envelopes, teacher redistribution and capacity sensitivity.',
 seismograph:'Identify exact-cohort competency gaps, mapped prerequisites and persistent learning deficits.',
 research:'Ask supported research questions, compare evidence and retrieve cited analytical findings.',
 genome:'Open a governed longitudinal school digital twin, evidence coverage and current intervention outcomes.',
 inclusion:'Analyse mainstream and stage-based SNE support, accessibility, assistive technology and specialist resource gaps.',
 pathways:'Explore senior school subject combinations, first-choice demand, seats and readiness.',
 advanced:'Explore exact education cohorts, institutional distributions and matched-period comparisons.',
 priority:'Review evidence, prioritise risks and track overdue cases.',
 interventions:'Manage proposals, delivery milestones and verified outcomes.',
 qa:'Review institutional assessments and corrective actions.',
 inbox:'Read assigned risk notifications.',
 freshness:'Inspect source reporting coverage and freshness.',
 data:'Receive spreadsheets, reconcile school master data and review batches.',
 reports:'Create, review and publish versioned reports.',
 forecast:'Explore governed forecasts and evidence quality.',
 scenarios:'Compare alternatives and resource allocation constraints.',
 models:'Review model evidence and monitoring results.',
 rules:'Maintain governed risk rule versions.',
 administration:'Manage authorised registry, assignments and source configuration.',
 activity:'Review your assignment-bound audit activity.'
};
export function groupModules(allowed,search=''){
 const permitted=new Set(allowed),needle=search.trim().toLowerCase();
 return groups.map(g=>({name:g.name,items:g.items.filter(id=>permitted.has(id)&&(!needle||(id+' '+moduleDescriptions[id]+' '+g.name).toLowerCase().includes(needle)))})).filter(g=>g.items.length);
}
export function countStates(rows){const counts={};for(const row of rows)counts[row.state]=(counts[row.state]??0)+1;return counts;}
