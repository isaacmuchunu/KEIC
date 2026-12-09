import type {ForecastResult,Measure} from '../forecast/types';
export type ModelAction='submit'|'approve'|'reject'|'suspend';
export interface ModelRecord{id:string;title:string;measure:Measure;metric:string;policyVersion:string;publicationVersion:number;state:string;version:number;evidenceDigest:string;createdAt:string}
export interface ModelRegister{items:ModelRecord[];truncated:boolean;canCreate:boolean;canMonitor?:boolean;synthetic:boolean}
export interface ModelDetail extends ModelRecord{evidence:ForecastResult|null;status:string;monitoring?:MonitorHistory[];actions:ModelAction[];events:{sequence:number;action:ModelAction;rationale:string;createdAt:string}[];synthetic:boolean;operationalAction:boolean}
export interface ModelResult{id:string;state:string;version:number;synthetic:boolean}

export interface MonitorHistory{id:string;evaluationVersion:number;publicationVersion:number|null;status:string;reason:string;createdAt:string}
export interface MonitorCheck{id:string;evaluationId:string;title:string;version:number;publicationVersion:number|null;status:string;reason:string;checkedAt:string}
export interface MonitorResult{checks:MonitorCheck[];synthetic:boolean;operationalAction:boolean}
