import type {ForecastResult,Measure} from '../forecast/types';
export type ModelAction='submit'|'approve'|'reject'|'suspend';
export interface ModelRecord{id:string;title:string;measure:Measure;metric:string;policyVersion:string;publicationVersion:number;state:string;version:number;evidenceDigest:string;createdAt:string}
export interface ModelRegister{items:ModelRecord[];truncated:boolean;canCreate:boolean;synthetic:boolean}
export interface ModelDetail extends ModelRecord{evidence:ForecastResult|null;status:string;actions:ModelAction[];events:{sequence:number;action:ModelAction;rationale:string;createdAt:string}[];synthetic:boolean;operationalAction:boolean}
export interface ModelResult{id:string;state:string;version:number;synthetic:boolean}
