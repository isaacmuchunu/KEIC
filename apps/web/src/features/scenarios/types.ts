export type Mode='ENROLMENT'|'STAFFING'|'FACILITIES';
export type ScenarioAction='submit'|'approve'|'reject';
export interface SchoolBaseline{id:string;code:string;name:string;demand:number;resource:number|null}
export interface Baseline{rootId:string;periodId:string;publicationVersion:number;domain:string;metric:string;dimensions:string;mode:Mode;unit:string;schools:SchoolBaseline[];lineageDigest:string;policyVersion:string}
export interface BaselineResponse{baseline:Baseline;baselineDigest:string;synthetic:boolean}
export interface Addition{institutionId:string;units:number}
export interface Transfer{fromId:string;toId:string;units:number}
export interface Alternative{name:string;growthBps:number;unitCostKes:number;transferCostKes:number;additions:Addition[];transfers:Transfer[]}
export interface Assumptions{budgetKes:number;maxAddedUnits:number;growthStressBps:number;costStressBps:number;alternatives:Alternative[]}
export interface ScenarioCreate{title:string;baselineDigest:string;requestId:string;assumptions:Assumptions}
export interface ScenarioRow{id:string;code:string;name:string;demand:number;resource:number|null;baselineDeficit:number|null;deficit:number|null;added:number;incoming:number;outgoing:number}
export interface Evaluation{growthBps:number;costKes:string;added:number;moved:number;demand:number;resource:number|null;deficit:number|null;feasible:boolean;violations:string[];rows:ScenarioRow[]}
export interface Comparison{policyVersion:string;baseline:{demand:number;resource:number|null;deficit:number|null};alternatives:{name:string;normal:Evaluation;stress:Evaluation}[];interpretation:string;operationalAction:boolean}
export interface ScenarioRecord{id:string;title:string;mode:Mode;metric:string;publicationVersion:number;state:string;version:number;baselineDigest:string;resultDigest:string;createdAt:string}
export interface ScenarioRegister{items:ScenarioRecord[];canCreate:boolean;synthetic:boolean;truncated:boolean}
export interface ScenarioDetail extends ScenarioRecord{content:{baseline:Baseline;assumptions:Assumptions;result:Comparison;optimisation?:{policy:AllocationPolicy;policyVersion:string;proposalDigest:string}|null}|null;actions:ScenarioAction[];events:{sequence:number;action:ScenarioAction;rationale:string;createdAt:string}[];synthetic:boolean;operationalAction:boolean}
export interface ScenarioResult{id:string;state:string;version:number;synthetic:boolean}

export interface AllocationPolicy{budgetKes:number;maxAddedUnits:number;maxTransferredUnits:number;growthBps:number;growthStressBps:number;costStressBps:number;unitCostKes:number;transferCostKes:number}
export interface OptimisationInput extends AllocationPolicy{baselineDigest:string}
export interface OptimisationResult{policyVersion:string;status:'PROPOSAL'|'NO_FEASIBLE_IMPROVEMENT';baselineDigest:string;proposalDigest:string;result:Comparison|null;synthetic:boolean;operationalAction:boolean}
