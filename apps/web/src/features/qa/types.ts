export type QaAction='submit'|'issue'|'submit_plan'|'accept_plan'|'record_completion'|'verify'|'return_for_work'|'close';
export interface FindingInput{standardRef:string;severity:string;title:string;observation:string;evidenceRef:string;evidenceHash:string}
export interface VisitInput{institutionId:string;title:string;visitedAt:string;findings:FindingInput[]}
export interface PlanItem{findingId:string;action:string;dueAt:string}
export interface CompletionItem{findingId:string;description:string;evidenceRef:string;evidenceHash:string}
export interface QaMutation{action:QaAction;expectedVersion:number;rationale:string;plan?:PlanItem[];completion?:CompletionItem[];evidenceReviewed?:boolean}
export interface VisitResult{id:string;state:string;version:number;synthetic:boolean}
export interface VisitRow extends Omit<VisitResult,'synthetic'>{institutionId:string;title:string;visitedAt:string;attempt:number;_count:{findings:number}}
export interface QaRegister{items:VisitRow[];institutions:{id:string;name:string;code:string}[];canCreate:boolean;truncated:boolean;synthetic:boolean}
export interface Finding{id:string;standardRef:string;severity:string;title:string;observation:string|null;evidenceRef:string|null;evidenceHash:string|null}
export interface QaEvent{sequence:number;attempt:number;action:QaAction;fromState:string;toState:string;rationale:string|null;createdAt:string;detail:{items?:(PlanItem|Partial<CompletionItem>)[];evidenceReviewed?:boolean;artifactVerification?:string}|null}
export interface VisitDetail extends VisitResult{institutionId:string;title:string;visitedAt:string;attempt:number;findings:Finding[];events:QaEvent[];actions:QaAction[];evidenceVisible:boolean;artifactVerification:string}
