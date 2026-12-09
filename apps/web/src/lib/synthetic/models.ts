import {forecastFixture} from './forecast';
import type {ModelDetail,ModelRegister,ModelRecord} from '../../features/models/types';
export const modelRecord:ModelRecord={id:'demo-model',title:'Synthetic enrolment evaluation',measure:'ENROLMENT',metric:'reported_enrolment',policyVersion:'E13-FORECAST-v1',publicationVersion:1,state:'DRAFT',version:0,evidenceDigest:'d'.repeat(64),createdAt:'2026-02-01T00:00:00Z'};
export const modelRegister:ModelRegister={items:[modelRecord],truncated:false,canCreate:true,synthetic:true};
export const modelDetail:ModelDetail={...modelRecord,evidence:forecastFixture,status:'BASELINE_GATE_PASSED',actions:['submit'],events:[],synthetic:true,operationalAction:false};
