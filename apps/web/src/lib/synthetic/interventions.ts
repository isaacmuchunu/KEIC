import type {InterventionDetail,InterventionRegister,Recommendation} from '../../features/interventions/types';
export const fixtureInterventionId='demo-intervention';
export const fixtureTitle='Synthetic staffing reconciliation';
export const fixtureProposalId='demo-proposal';
export const fixtureAuthorityId='demo-authority';
export const fixtureCase='demo-case';
export const fixtureEvaluation='demo-evaluation';
export function fixtureIntervention(readOnly:boolean,state='DRAFT',version=0):InterventionDetail{
 return {intervention:{id:fixtureInterventionId,caseId:fixtureCase,state,category:'STAFFING_REVIEW',version,deadline:'2030-03-01T00:00:00Z',institution:{id:'school',name:'Demonstration school',code:'DEMO-SCHOOL'}},
 proposals:[{id:fixtureProposalId,revision:1,title:fixtureTitle,rationale:'Review the synthetic staffing deficit.',expectedOutcome:'Improve reported staffing coverage.',estimatedCost:'800',currency:'KES',targetValue:'90',targetDirection:'HIGHER',evidenceEvaluationId:fixtureEvaluation,actionPlan:{milestones:[{key:1,title:'Validate establishment',dueAt:'2030-02-01T00:00:00Z'}]},decisions:[]}],
 history:[],actions:readOnly?[]:state==='DRAFT'?['submit','cancel']:[],authorities:!readOnly&&state==='UNDER_REVIEW'?[{id:fixtureAuthorityId,action:'TECHNICAL',monetaryLimit:'1000'}]:[],stage:state==='UNDER_REVIEW'?'TECHNICAL':null,canRevise:!readOnly&&state==='DRAFT',readOnly,truncated:false,synthetic:true};
}
export function fixtureInterventionRegister(readOnly:boolean):InterventionRegister{
 const d=fixtureIntervention(readOnly),p=d.proposals[0];
 return {items:[{id:d.intervention.id,state:d.intervention.state,version:d.intervention.version,category:d.intervention.category,deadline:d.intervention.deadline,institution:d.intervention.institution,title:p.title,revision:p.revision,estimatedCost:p.estimatedCost,currency:p.currency}],eligibleCases:readOnly?[]:[{id:fixtureCase,rule:'Synthetic staffing review'}],truncated:false,readOnly,synthetic:true};
}
export const fixtureRecommendation:Recommendation={category:'STAFFING_REVIEW',actions:['Validate establishment'],caseId:fixtureCase,operationalAction:false,synthetic:true,evidence:[{id:fixtureEvaluation,observedValue:'70',evaluatedAt:'2026-02-01T00:00:00Z',ruleVersion:{operator:'LT',threshold:'80'},indicator:{value:'70',publication:{version:1}}}]};
