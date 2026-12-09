import type {CaseDetail,CaseAction} from '../../features/risk/types';
export const fixtureCaseId='demo-case';
export const fixtureRule='Synthetic staffing review';
export function fixtureCase(readOnly:boolean,version=0,state='OPEN'):CaseDetail{
 const actions:CaseAction[]=readOnly?[]:state==='OPEN'?['acknowledge']:state==='ACKNOWLEDGED'?['review']:[];
 return {case:{id:fixtureCaseId,institution:{id:'school',name:'Demonstration school',code:'DEMO-SCHOOL'},rule:fixtureRule,state,severity:'HIGH',version,openedAt:'2026-02-01T00:00:00Z',reviewDueAt:'2026-02-10T00:00:00Z',assigned:true,escalationLevel:0},
 evidence:[{id:'demo-evidence',result:'BREACH',observedValue:'70.000000',coverage:'100',explanation:'Synthetic recorded breach',evaluatedAt:'2026-02-01T00:00:00Z',ruleVersion:{version:1,operator:'LT',threshold:'80'},indicator:{suppressed:false,publication:{version:1}}}],
 history:[{sequence:0,fromState:null,toState:'OPEN',action:'DETECTED',rationale:'Synthetic evidence recorded',occurredAt:'2026-02-01T00:00:00Z'}],truncated:false,actions,assignees:[],readOnly,synthetic:true};
}
