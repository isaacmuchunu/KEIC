import {Domain,Prisma} from '@prisma/client';
export const categories:Record<Domain,readonly string[]>={WORKFORCE:['STAFFING_REVIEW'],LEARNERS:['PARTICIPATION_REVIEW'],LEARNING:['LEARNING_SUPPORT'],INFRASTRUCTURE:['FACILITY_REVIEW'],ICT:['ICT_REMEDIATION']};
export function recommendations(domain:Domain){
 const actions:Record<Domain,string[]>={WORKFORCE:['Reconcile staff establishment and deployment','Review distribution with authorised staffing officers','Document feasible options and constraints'],LEARNERS:['Validate attendance or transition returns','Review barriers with institution leadership','Agree a monitored support plan'],LEARNING:['Validate assessment comparability','Review competency support needs','Agree targeted learning support'],INFRASTRUCTURE:['Inspect affected facilities','Validate usable capacity and safety constraints','Prepare prioritised remedial options'],ICT:['Verify asset and connectivity records','Diagnose operational constraints','Prepare maintenance or support options']};
 return {category:categories[domain][0],actions:actions[domain],status:'ADVISORY_REQUIRES_HUMAN_REVIEW',cost:null,operationalAction:false};
}
export function approvalStages(cost:Prisma.Decimal){return cost.gt(0)?['TECHNICAL','FINANCIAL']:['TECHNICAL'];}
export function nextStage(cost:Prisma.Decimal,decisions:readonly {stage:string;decision:string}[]){
 const stages=approvalStages(cost);if(decisions.some(d=>d.decision!=='APPROVE'))return null;
 return stages.find(stage=>!decisions.some(d=>d.stage===stage))??null;
}
