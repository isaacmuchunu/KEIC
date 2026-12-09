export type ReportTemplate='INDICATOR_BRIEF'|'DETAILED_REGISTER'|'ENROLMENT_PROFILE';
export type ReportFormat='PDF'|'XLSX'|'CSV';
export type ReportAction='submit'|'approve'|'reject'|'publish';
export interface ReportRow{code:string;name:string;unit:string;value:string;reporting:number;expected:number;coverage:string}
export interface ReportPayload{rootName:string;rootCode:string;periodCode:string;publicationVersion:number;metric:string;metricVersion:number;dimensions:string;domain:string;purpose:string;rows:ReportRow[];lineageDigest:string;oldestObservation:string;latestObservation:string}
export interface ReportRecord{id:string;familyId:string;revision:number;predecessorId:string|null;title:string;template:ReportTemplate;metric:string;publicationVersion:number;dimensions:string;state:string;version:number;digest:string;createdAt:string}
export interface ReportRegister{items:ReportRecord[];canCreate:boolean;truncated:boolean;synthetic:boolean}
export interface ReportDetail extends ReportRecord{payload:ReportPayload|null;actions:ReportAction[];canRevise:boolean;canDownload:boolean;events:{sequence:number;action:ReportAction;fromState:string;toState:string;rationale:string;createdAt:string}[];synthetic:boolean}
export interface ReportCreate{title:string;template:ReportTemplate;predecessorId?:string}
export interface ReportResult{id:string;state:string;version:number;synthetic:boolean}
export interface ReportDownload{filename:string;format:ReportFormat;base64:string;sha256:string;synthetic:boolean}
