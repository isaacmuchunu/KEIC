export interface TaskEvidence{id:string;attempt:number;artifactRef:string;artifactHash:string;description:string;submittedAt:string}
export interface Task{id:string;milestoneKey:number;title:string;dueAt:string;state:string;version:number;attempt:number;assignedToMe:boolean;completedAt:string|null;overdue:boolean;canStart:boolean;canRecord:boolean;canComplete:boolean;evidence:TaskEvidence[]}
export interface Execution{id:string;version:number;state:string;readOnly:boolean;canAssign:boolean;canComplete:boolean;assignees:{id:string;label:string}[];milestones:{key:number;title:string;dueAt:string}[];tasks:Task[];synthetic:boolean;evidenceVerification:'DECLARED_METADATA_ONLY'}
export interface Versioned{expectedVersion:number;rationale:string}
export interface AssignmentInput extends Versioned{assignments:{milestoneKey:number;assigneeId:string}[]}
export interface TaskInput extends Versioned{taskVersion:number;action:'start'|'complete'}
export interface EvidenceInput extends Versioned{taskVersion:number;artifactRef:string;artifactHash:string;description:string}
