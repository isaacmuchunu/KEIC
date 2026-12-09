export type CaseAction='acknowledge'|'review'|'verify'|'dismiss'|'resolve'|'close'|'reopen'|'assign'|'escalate';
export interface CaseEvidence {
 id:string; result:'BREACH'|'CLEAR'; observedValue:string|null; coverage:string|null;
 explanation:unknown; evaluatedAt:string;
 ruleVersion:{version:number;operator:string;threshold:string};
 indicator:{suppressed:boolean;publication:{version:number}};
}
export interface CaseTransition {
 sequence:number;fromState:string|null;toState:string;action:string;rationale:string;occurredAt:string;
}
export interface CaseDetail {
 case:{id:string;institution:{id:string;name:string;code:string};rule:string;state:string;severity:string;
 version:number;openedAt:string;reviewDueAt:string|null;assigned:boolean;escalationLevel:number};
 evidence:CaseEvidence[];history:CaseTransition[];truncated:boolean;actions:CaseAction[];
 assignees:{id:string;label:string}[];readOnly:boolean;synthetic:boolean;
}
export interface CaseMutation {
 action:CaseAction;expectedVersion:number;rationale:string;ownerId?:string;dueAt?:string;evidenceId?:string;
}
export interface CaseMutationResult {id:string;state:string;version:number;synthetic:boolean}
