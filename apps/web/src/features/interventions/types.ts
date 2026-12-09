export interface InterventionRow {
 id:string;state:string;version:number;category:string;deadline:string|null;
 institution:{id:string;name:string;code:string};title:string;revision:number;estimatedCost:string|null;currency:string;
}
export interface InterventionRegister {items:InterventionRow[];eligibleCases:{id:string;rule:string}[];truncated:boolean;readOnly:boolean;synthetic:boolean}
export interface Milestone {key:number;title:string;dueAt:string}
export interface Proposal {
 id:string;revision:number;title:string;rationale:string;expectedOutcome:string;estimatedCost:string|null;currency:string;
 targetValue:string|null;targetDirection:string|null;evidenceEvaluationId:string|null;actionPlan:{milestones:Milestone[]};
 decisions:{stage:string;decision:string;rationale:string;decidedAt:string}[];
}
export interface InterventionDetail {
 intervention:{id:string;caseId:string;state:string;category:string;version:number;deadline:string|null;institution:InterventionRow['institution']};
 proposals:Proposal[];
 history:{sequence:number;fromState:string|null;toState:string;action:string;rationale:string;occurredAt:string}[];
 actions:('submit'|'review'|'cancel')[];
 authorities:{id:string;action:string;monetaryLimit:string}[];
 stage:string|null;canRevise:boolean;readOnly:boolean;truncated:boolean;synthetic:boolean;
}
export interface Recommendation {
 category:string;actions:string[];caseId:string;operationalAction:false;synthetic:boolean;
 evidence:{id:string;observedValue:string|null;evaluatedAt:string;ruleVersion:{operator:string;threshold:string};indicator:{value:string;publication:{version:number}}}[];
}
export interface ProposalInput {
 evidenceEvaluationId:string;title:string;rationale:string;expectedOutcome:string;estimatedCost:string;
 targetValue:string;targetDirection:'HIGHER'|'LOWER';deadline:string;milestones:{title:string;dueAt:string}[];
}
export interface MutationResult {id:string;state:string;version:number;synthetic:boolean}
export type WorkflowInput={expectedVersion:number;rationale:string;action:'submit'|'review'|'cancel'};
export type DecisionInput={expectedVersion:number;rationale:string;proposalId:string;authorityId:string;decision:'APPROVE'|'REJECT'|'REQUEST_REVISION'};
