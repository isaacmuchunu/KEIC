import {inclusionCategories} from './inclusion-catalogue';
import {educationLevels,gradeMatchesLevel} from './education-levels';
export type Kind='ENROLMENT'|'ATTENDANCE'|'TRANSITION'|'WORKFORCE'|'COMPETENCY'|'FACILITY'|'ICT_ASSET'|'CONNECTIVITY'|'PATHWAY'|'INCLUSION'|'INCLUSION_ACCESS'|'INCLUSION_DEVICE'|'INCLUSION_STAFF';
export const kindDomain:Record<Kind,string>={ENROLMENT:'LEARNERS',ATTENDANCE:'LEARNERS',TRANSITION:'LEARNERS',WORKFORCE:'WORKFORCE',COMPETENCY:'LEARNING',FACILITY:'INFRASTRUCTURE',ICT_ASSET:'ICT',CONNECTIVITY:'ICT',PATHWAY:'LEARNERS',INCLUSION:'LEARNERS',INCLUSION_ACCESS:'INFRASTRUCTURE',INCLUSION_DEVICE:'ICT',INCLUSION_STAFF:'WORKFORCE'};
type Row=Record<string,unknown>;
const validText=(v:unknown)=>typeof v==='string'&&v.trim().length>0&&v.length<=100;
const uint=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=2147483647;
const decimal=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=9999999999;
const levels:readonly string[]=educationLevels;
const fields:Record<Kind,string[]>={ENROLMENT:['level','gradeCode','sexCode','count'],ATTENDANCE:['gradeCode','attendedDays','expectedDays'],TRANSITION:['originGradeCode','destinationLevel','eligible','confirmed','unresolved'],WORKFORCE:['staffCategory','learningAreaCode','measureUnit','deployed','required'],COMPETENCY:['assessmentCode','instrumentVersion','gradeCode','learningAreaCode','competencyCode','assessed','attained'],FACILITY:['category','total','usable','capacity','occupancy'],ICT_ASSET:['assetCategory','inventory','operational','faulty'],CONNECTIVITY:['connected','bandwidthMbps','availableMinutes','observedMinutes'],PATHWAY:['recordType','gradeCode','pathwayCode','combinationCode','demand','confirmed','unresolved','capacity','enrolled','teacherRequired','teacherDeployed','roomRequired','roomReady'],INCLUSION:["level","gradeCode","provisionMode","enrolled","supportRequired","supportPlanned","supportReceived"],INCLUSION_ACCESS:["categoryCode","required","assessed","accessible"],INCLUSION_DEVICE:["categoryCode","required","available","functional"],INCLUSION_STAFF:["categoryCode","required","deployed"]};
export function validatePayload(kind:Kind,p:Row):string[]{
 const errors:string[]=[];
 if(!fields[kind])return ['UNKNOWN_KIND'];
 if(Object.keys(p).some(k=>!fields[kind].includes(k)))errors.push('UNKNOWN_FIELD');
 const ints=(...keys:string[])=>keys.every(k=>uint(p[k]));
 const texts=(...keys:string[])=>keys.every(k=>validText(p[k]));
 const n=(k:string)=>Number(p[k]);
 const optionalInt=(k:string)=>p[k]==null||uint(p[k]);
 let ok=false;
 switch(kind){
 case 'ENROLMENT':ok=levels.includes(String(p.level))&&gradeMatchesLevel(String(p.level),String(p.gradeCode))&&texts('gradeCode','sexCode')&&['M','F','UNKNOWN'].includes(String(p.sexCode))&&ints('count');break;
 case 'ATTENDANCE':ok=texts('gradeCode')&&ints('attendedDays','expectedDays')&&n('attendedDays')<=n('expectedDays');break;
 case 'TRANSITION':ok=texts('originGradeCode')&&levels.includes(String(p.destinationLevel))&&ints('eligible','confirmed','unresolved')&&n('confirmed')+n('unresolved')<=n('eligible');break;
 case 'WORKFORCE':ok=texts('staffCategory')&&(p.learningAreaCode==null||validText(p.learningAreaCode))&&['HEADCOUNT','FTE'].includes(String(p.measureUnit))&&decimal(p.deployed)&&decimal(p.required)&&(p.measureUnit!=='HEADCOUNT'||ints('deployed','required'));break;
 case 'COMPETENCY':ok=texts('assessmentCode','instrumentVersion','gradeCode','learningAreaCode','competencyCode')&&ints('assessed','attained')&&n('attained')<=n('assessed');break;
 case 'FACILITY':ok=texts('category')&&ints('total','usable')&&n('usable')<=n('total')&&optionalInt('capacity')&&optionalInt('occupancy');break;
 case 'ICT_ASSET':ok=texts('assetCategory')&&ints('inventory','operational','faulty')&&n('operational')+n('faulty')<=n('inventory');break;
 case 'INCLUSION':ok=levels.includes(String(p.level))&&gradeMatchesLevel(String(p.level),String(p.gradeCode))&&(p.level==='SNE'?p.provisionMode==='STAGE_BASED':p.provisionMode==='MAINSTREAM')&&ints('enrolled','supportRequired','supportPlanned','supportReceived')&&n('supportRequired')<=n('enrolled')&&n('supportPlanned')<=n('supportRequired')&&n('supportReceived')<=n('supportRequired');break;
 case 'INCLUSION_ACCESS':ok=inclusionCategories.INCLUSION_ACCESS.some(c=>c===p.categoryCode)&&ints('required','assessed','accessible')&&n('accessible')<=n('assessed')&&n('assessed')<=n('required');break;
 case 'INCLUSION_DEVICE':ok=inclusionCategories.INCLUSION_DEVICE.some(c=>c===p.categoryCode)&&ints('required','available','functional')&&n('functional')<=n('available');break;
 case 'INCLUSION_STAFF':ok=inclusionCategories.INCLUSION_STAFF.some(c=>c===p.categoryCode)&&ints('required','deployed');break;
 case 'PATHWAY':{
  const code=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(v);
  const none=(...ks:string[])=>ks.every(k=>p[k]===null);
  const pair=(a:string,b:string)=>none(a,b)||ints(a,b);
  const all=fields.PATHWAY.every(k=>Object.hasOwn(p,k));
  ok=all&&code(p.pathwayCode)&&code(p.combinationCode)&&(p.recordType==='DEMAND'?p.gradeCode==='G9'&&ints('demand','confirmed','unresolved')&&n('confirmed')+n('unresolved')<=n('demand')&&none('capacity','enrolled','teacherRequired','teacherDeployed','roomRequired','roomReady'):p.recordType==='OFFER'&&['G10','G11','G12'].includes(String(p.gradeCode))&&ints('capacity','enrolled')&&none('demand','confirmed','unresolved')&&pair('teacherRequired','teacherDeployed')&&pair('roomRequired','roomReady'));
  break;
 }
 case 'CONNECTIVITY':ok=(p.connected===null||typeof p.connected==='boolean')&&(p.bandwidthMbps==null||decimal(p.bandwidthMbps))&&optionalInt('availableMinutes')&&optionalInt('observedMinutes')&&(p.availableMinutes==null||(p.observedMinutes!=null&&n('availableMinutes')<=n('observedMinutes')));break;
 }
 if(!ok)errors.push('INVALID_DOMAIN_FACT');return errors;
}
export function canonical(value:unknown):string {
 if(value===null||typeof value!=='object')return JSON.stringify(value)??'null';
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 const obj=value as Row;return '{'+Object.keys(obj).sort().map(k=>JSON.stringify(k)+':'+canonical(obj[k])).join(',')+'}';
}
export function dimensions(kind:Kind,p:Row):Row{
 const keys:Record<Kind,string[]>={ENROLMENT:['level','gradeCode','sexCode'],ATTENDANCE:['gradeCode'],TRANSITION:['originGradeCode','destinationLevel'],WORKFORCE:['staffCategory','learningAreaCode','measureUnit'],COMPETENCY:['assessmentCode','instrumentVersion','gradeCode','learningAreaCode','competencyCode'],FACILITY:['category'],ICT_ASSET:['assetCategory'],CONNECTIVITY:[],PATHWAY:['recordType','gradeCode','pathwayCode','combinationCode'],INCLUSION:["level","gradeCode","provisionMode"],INCLUSION_ACCESS:["categoryCode"],INCLUSION_DEVICE:["categoryCode"],INCLUSION_STAFF:["categoryCode"]};
 return Object.fromEntries(keys[kind].map(k=>[k,p[k]??null]));
}
