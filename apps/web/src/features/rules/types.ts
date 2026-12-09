export type RuleAction='revise'|'approve'|'retire';
export interface RuleVersion{id:string;version:number;state:string;definition:{code:string;unit:string};dimensionKey:string;threshold:string;operator:string;minimumCoverage:string;maxAgeHours:number|null;severity:string;approvalRationale:string|null;actions:RuleAction[]}
export interface RuleRegister{canDraft:boolean;definitions:{id:string;code:string;unit:string;dimensions:string[]}[];items:{id:string;name:string;versions:RuleVersion[]}[];truncated:boolean;synthetic:boolean}
export interface RuleInput{threshold:string;operator:string;minimumCoverage:number;maxAgeHours:number;severity:string}
export interface RuleDraft extends RuleInput{definitionId:string;name:string;dimensions:string}
export interface RuleResult{id:string;state:string;synthetic:boolean}
export interface Inbox{items:{id:string;templateCode:string;safePayload:{caseId:string};createdAt:string;readAt:string|null}[];truncated:boolean;synthetic:boolean}
