// Browser acceptance fixtures only; never imported by the authenticated app.
import type {DataRegister,BatchDetail} from '../../features/data/types';
export const fixtureDataRegister:DataRegister={sources:[{id:'demo-source',code:'DEMO-ENROLMENT',name:'Synthetic enrolment',enabled:true,refreshHours:24,contracts:[{id:'demo-contract',version:1,kinds:['ENROLMENT']}]}],institutions:[{id:'school',code:'DEMO-SCHOOL',name:'Demonstration school'}],items:[],canCreate:true,truncated:false,synthetic:true};
export const fixtureCsv='institutionId,periodId,kind,observedAt,payload\nschool,p,ENROLMENT,2026-02-01T00:00:00Z,"{""level"":""PRIMARY"",""gradeCode"":""G2"",""sexCode"":""F"",""count"":40}"';
export const fixtureBatch:BatchDetail={id:'demo-batch',state:'RECEIVED',source:{code:'DEMO-ENROLMENT',name:'Synthetic enrolment'},createdAt:'2026-02-01T00:00:00Z',rowCount:1,issues:[],facts:[],actions:['validate'],canRequestCorrection:false,correction:null,truncated:false,synthetic:true};

export const flatEnrolmentCsv='institutionCode,observedAt,level,gradeCode,sexCode,count\r\nDEMO-SCHOOL,2026-02-01T00:00:00Z,PRIMARY,G2,F,40\r\n';
