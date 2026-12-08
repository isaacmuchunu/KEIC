import {createHash} from 'node:crypto';
import {Kind,canonical,dimensions} from './import-validation';
export interface PublicationRow {institutionId:string;periodId:string;kind:Kind;observedAt:string;payload:Record<string,unknown>}
export const digest=(value:unknown)=>createHash('sha256').update(canonical(value)).digest('hex');
export const factKey=(row:PublicationRow)=>digest({institution:row.institutionId,period:row.periodId,kind:row.kind,dimensions:dimensions(row.kind,row.payload)});
export const dimensionKey=(row:PublicationRow)=>canonical(dimensions(row.kind,row.payload));
export function revisionPlan(previous:{id:string;revision:number;sourceId:string}|null,sourceId:string,approvedTarget:string|null){
 if(!previous){if(approvedTarget)throw Error('CORRECTION_TARGET_NOT_CURRENT');return {revision:1,supersedesId:null};}
 if(previous.sourceId!==sourceId)throw Error('SOURCE_CONFLICT');
 if(previous.id!==approvedTarget)throw Error('EXPLICIT_CURRENT_CORRECTION_REQUIRED');
 return {revision:previous.revision+1,supersedesId:previous.id};
}
