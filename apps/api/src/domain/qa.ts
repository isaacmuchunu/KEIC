export const qaActions=['submit','issue','submit_plan','accept_plan','record_completion','verify','return_for_work','close'] as const;
export type QaAction=typeof qaActions[number];
export const qaTransitions={
 submit:['DRAFT','SUBMITTED'],issue:['SUBMITTED','ISSUED'],submit_plan:['ISSUED','PLAN_SUBMITTED'],accept_plan:['PLAN_SUBMITTED','IMPLEMENTING'],record_completion:['IMPLEMENTING','AWAITING_VERIFICATION'],verify:['AWAITING_VERIFICATION','VERIFIED'],return_for_work:['AWAITING_VERIFICATION','ISSUED'],close:['VERIFIED','CLOSED']
} as const;
export const qaPermission:Record<QaAction,string>={submit:'qa:inspect',issue:'qa:review',submit_plan:'qa:respond',accept_plan:'qa:review',record_completion:'qa:respond',verify:'qa:verify',return_for_work:'qa:verify',close:'qa:verify'};
export function exactFindings(expected:string[],actual:string[]){return expected.length>0&&actual.length===expected.length&&new Set(actual).size===expected.length&&actual.every(id=>expected.includes(id));}
