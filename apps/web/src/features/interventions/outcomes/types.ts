import type {Versioned} from '../execution/types';
export type OutcomeAction='close'|'return_for_work'|'reopen';
export type OutcomeDecision='ACCEPTED'|'REJECTED'|'INCONCLUSIVE';
export interface OutcomeRecord{id:string;implementationSequence:number;result:OutcomeDecision;conclusion:string;limitations:string;verifiedAt:string;measurement:{baseline:string;followup:string;unit:string;target:string;direction:string;targetMet:boolean;change:unknown;interpretation:string}|null}
export interface OutcomeDetail{id:string;version:number;state:string;readOnly:boolean;canVerify:boolean;actions:OutcomeAction[];baseline:{value:string;unit:string;period:string;publication:number}|null;target:string|null;direction:string|null;candidates:{id:string;value:string;period:{code:string;year:number;term:number};publication:{version:number}}[];items:OutcomeRecord[];truncated:boolean;synthetic:boolean;interpretation:string}
export interface VerifyInput extends Versioned{followupId:string;decision:OutcomeDecision;limitations:string;evidenceReviewed:boolean}
export interface CorrectInput extends Versioned{action:OutcomeAction}
