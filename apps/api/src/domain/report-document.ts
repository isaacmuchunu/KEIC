import {createHash} from 'node:crypto';
import {canonical} from './import-validation';
export const templates=['INDICATOR_BRIEF','DETAILED_REGISTER','ENROLMENT_PROFILE'] as const;
export type Template=typeof templates[number];
export const reportActions=['submit','approve','reject','publish'] as const;
export type ReportAction=typeof reportActions[number];
export const reportTransitions={submit:['DRAFT','SUBMITTED'],approve:['SUBMITTED','APPROVED'],reject:['SUBMITTED','REJECTED'],publish:['APPROVED','PUBLISHED']} as const;
export const reportPermissions={submit:'report:draft',approve:'report:approve',reject:'report:approve',publish:'report:publish'} as const;
export interface ReportRow{code:string;name:string;unit:string;value:string;reporting:number;expected:number;coverage:string}
export interface ReportPayload{rootName:string;rootCode:string;periodCode:string;publicationVersion:number;metric:string;metricVersion:number;dimensions:string;domain:string;purpose:string;rows:ReportRow[];lineageDigest:string;oldestObservation:string;latestObservation:string}
export function reportDigest(p:ReportPayload){return createHash('sha256').update(canonical(p)).digest('hex');}
