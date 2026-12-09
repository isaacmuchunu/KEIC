import type {Domain} from '../../types';
export type ProfileOption={code:string;domain:Domain;title:string;required:string[];optional:string[]};
export const profileOptions:ProfileOption[]=[
 {code:'ENROLMENT_EQUITY',domain:'LEARNERS',title:'Enrolment and sex-disaggregated participation',required:['gradeCode'],optional:[]},
 {code:'ATTENDANCE',domain:'LEARNERS',title:'Learner attendance',required:['gradeCode'],optional:[]},
 {code:'TRANSITION',domain:'LEARNERS',title:'Cohort transition',required:['originGradeCode','destinationLevel'],optional:[]},
 {code:'WORKFORCE',domain:'WORKFORCE',title:'Teacher establishment and deployment',required:['staffCategory','measureUnit'],optional:['learningAreaCode']},
 {code:'LEARNING',domain:'LEARNING',title:'Comparable learning attainment',required:['assessmentCode','instrumentVersion','gradeCode','learningAreaCode','competencyCode'],optional:[]},
 {code:'FACILITIES',domain:'INFRASTRUCTURE',title:'Facility condition and capacity',required:['category'],optional:[]},
 {code:'DEVICES',domain:'ICT',title:'Digital device readiness',required:['assetCategory'],optional:[]},
 {code:'CONNECTIVITY',domain:'ICT',title:'Connectivity and availability',required:[],optional:[]}
];
export const fieldLabels:Record<string,string>={gradeCode:'Grade / SNE stage',originGradeCode:'Origin grade / stage',destinationLevel:'Destination level',staffCategory:'Staff category code',measureUnit:'Measure unit',learningAreaCode:'Learning area code',assessmentCode:'Assessment code',instrumentVersion:'Instrument version',competencyCode:'Competency code',category:'Facility category code',assetCategory:'Asset category code'};
