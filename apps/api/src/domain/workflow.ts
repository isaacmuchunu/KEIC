// Pure domain policy. No direct database access or implicit authorization.
export type InterventionStatus = 'DRAFT'|'SUBMITTED'|'UNDER_REVIEW'|'REVISION_REQUIRED'|'REJECTED'|'APPROVED'|'ASSIGNED'|'IN_PROGRESS'|'AWAITING_VERIFICATION'|'VERIFIED'|'CLOSED'|'CANCELLED';
export type InterventionAction = 'submit'|'review'|'request_revision'|'reject'|'approve'|'assign'|'start'|'complete'|'verify'|'return_for_work'|'close'|'reopen'|'cancel';
const interventionTransitions: Partial<Record<InterventionStatus, Partial<Record<InterventionAction, InterventionStatus>>>> = {
 DRAFT:{submit:'SUBMITTED',cancel:'CANCELLED'},
 SUBMITTED:{review:'UNDER_REVIEW',cancel:'CANCELLED'},
 UNDER_REVIEW:{request_revision:'REVISION_REQUIRED',reject:'REJECTED',approve:'APPROVED'},
 REVISION_REQUIRED:{submit:'SUBMITTED',cancel:'CANCELLED'},
 APPROVED:{assign:'ASSIGNED'},
 ASSIGNED:{start:'IN_PROGRESS'},
 IN_PROGRESS:{complete:'AWAITING_VERIFICATION'},
 AWAITING_VERIFICATION:{verify:'VERIFIED',return_for_work:'IN_PROGRESS'},
 VERIFIED:{close:'CLOSED'},
 CLOSED:{reopen:'IN_PROGRESS'},
};
export function interventionNext(state: InterventionStatus, action: InterventionAction): InterventionStatus {
 const next=interventionTransitions[state]?.[action];
 if(!next) throw new Error('INVALID_INTERVENTION_TRANSITION');
 return next;
}
export type RiskStatus = 'OPEN'|'ACKNOWLEDGED'|'UNDER_REVIEW'|'VERIFIED'|'DISMISSED'|'RESOLVED'|'CLOSED';
export type RiskAction = 'acknowledge'|'review'|'verify'|'dismiss'|'resolve'|'close'|'reopen';
const riskTransitions: Partial<Record<RiskStatus, Partial<Record<RiskAction,RiskStatus>>>> = {
 OPEN:{acknowledge:'ACKNOWLEDGED'},
 ACKNOWLEDGED:{review:'UNDER_REVIEW'},
 UNDER_REVIEW:{verify:'VERIFIED',dismiss:'DISMISSED'},
 VERIFIED:{resolve:'RESOLVED'},
 RESOLVED:{close:'CLOSED',reopen:'UNDER_REVIEW'},
 DISMISSED:{reopen:'UNDER_REVIEW'},
 CLOSED:{reopen:'UNDER_REVIEW'},
};
export function riskNext(state: RiskStatus, action: RiskAction): RiskStatus {
 const next=riskTransitions[state]?.[action];
 if(!next) throw new Error('INVALID_RISK_TRANSITION');
 return next;
}
