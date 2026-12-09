import type {ReportDetail,ReportRegister,ReportPayload,ReportRecord} from '../../features/reporting/types';
export const reportPayload:ReportPayload={rootName:'Demonstration school',rootCode:'DEMO-SCHOOL',periodCode:'DEMO-TERM',publicationVersion:1,metric:'reported_enrolment',metricVersion:1,dimensions:'{}',domain:'LEARNERS',purpose:'DEMO',rows:[{code:'DEMO-SCHOOL',name:'Demonstration school',unit:'learners',value:'124.000000',reporting:1,expected:1,coverage:'100.0000'}],lineageDigest:'a'.repeat(64),oldestObservation:'2026-02-01T00:00:00Z',latestObservation:'2026-02-01T00:00:00Z'};
export const reportRecord:ReportRecord={id:'demo-report',familyId:'demo-family',revision:1,predecessorId:null,title:'Synthetic enrolment brief',template:'INDICATOR_BRIEF',metric:'reported_enrolment',publicationVersion:1,dimensions:'{}',state:'DRAFT',version:0,digest:'b'.repeat(64),createdAt:'2026-02-01T00:00:00Z'};
export const reportingRegister:ReportRegister={items:[],canCreate:true,truncated:false,synthetic:true};
export const reportDraft:ReportDetail={...reportRecord,payload:reportPayload,actions:['submit'],canRevise:false,canDownload:false,events:[],synthetic:true};
export const reportPublished:ReportDetail={...reportDraft,state:'PUBLISHED',version:3,actions:[],canDownload:true};
export const reportCsv='Synthetic report only\r\nArea,Value\r\nDemonstration school,124\r\n';
