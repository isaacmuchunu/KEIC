import {Prisma,Domain} from '@prisma/client';
import {educationLevels,gradeMatchesLevel,regularGrades,sneStages} from './education-levels';
import {Kind} from './import-validation';
type Decimal=Prisma.Decimal;
const D=(v:Prisma.Decimal.Value)=>new Prisma.Decimal(v);
const sum=(xs:Decimal[])=>xs.reduce((a,b)=>a.plus(b),D(0));
export type Measure=string|number|Decimal|null|undefined;
export interface AnalyticalFact {id:string;logicalKey:string;institutionId:string;kind:Kind;observedAt:Date;payload:Record<string,Measure|boolean>}
export interface MetricSpec {code:string;domain:Domain;kind:Kind;unit:string;version:number;dimensions:readonly string[];operation:'SUM'|'RATIO'|'GAP'|'CONNECTED';numerator:string;denominator?:string;scale?:number;requiredDimensions?:readonly string[];fixed?:Readonly<Record<string,string>>;description:string}
const spec=(m:Omit<MetricSpec,'version'>):MetricSpec=>Object.freeze({...m,version:1});
const grade=['gradeCode'] as const, workforce=['staffCategory','learningAreaCode','measureUnit'] as const, competency=['assessmentCode','instrumentVersion','gradeCode','learningAreaCode','competencyCode'] as const;
export const metrics:readonly MetricSpec[]=Object.freeze([
 spec({code:'reported_enrolment',domain:'LEARNERS',kind:'ENROLMENT',unit:'learners',dimensions:['level','gradeCode','sexCode'],operation:'SUM',numerator:'count',description:'Sum of reported mutually exclusive enrolment cells, not a certified complete census'}),
 spec({code:'attendance_rate',domain:'LEARNERS',kind:'ATTENDANCE',unit:'percent',dimensions:grade,operation:'RATIO',numerator:'attendedDays',denominator:'expectedDays',scale:100,description:'Attended learner-days / expected learner-days'}),
 spec({code:'transition_rate',domain:'LEARNERS',kind:'TRANSITION',unit:'percent',dimensions:['originGradeCode','destinationLevel'],requiredDimensions:['originGradeCode','destinationLevel'],operation:'RATIO',numerator:'confirmed',denominator:'eligible',scale:100,description:'Confirmed transition of the selected origin/destination cohort'}),
 spec({code:'unresolved_transition_rate',domain:'LEARNERS',kind:'TRANSITION',unit:'percent',dimensions:['originGradeCode','destinationLevel'],requiredDimensions:['originGradeCode','destinationLevel'],operation:'RATIO',numerator:'unresolved',denominator:'eligible',scale:100,description:'Unresolved transition, not confirmed dropout'}),
 spec({code:'teacher_coverage',domain:'WORKFORCE',kind:'WORKFORCE',unit:'percent',dimensions:workforce,requiredDimensions:['staffCategory','measureUnit'],operation:'RATIO',numerator:'deployed',denominator:'required',scale:100,description:'Deployment / establishment; may exceed 100 percent'}),
 spec({code:'teacher_shortage',domain:'WORKFORCE',kind:'WORKFORCE',unit:'selected_measure',dimensions:workforce,requiredDimensions:['staffCategory','measureUnit'],operation:'GAP',numerator:'required',denominator:'deployed',description:'Sum of positive local staffing deficits, never netted against surpluses'}),
 spec({code:'teacher_surplus',domain:'WORKFORCE',kind:'WORKFORCE',unit:'selected_measure',dimensions:workforce,requiredDimensions:['staffCategory','measureUnit'],operation:'GAP',numerator:'deployed',denominator:'required',description:'Sum of positive local staffing surpluses'}),
 spec({code:'competency_attainment',domain:'LEARNING',kind:'COMPETENCY',unit:'percent',dimensions:competency,requiredDimensions:competency,operation:'RATIO',numerator:'attained',denominator:'assessed',scale:100,description:'Attainment for an explicitly selected comparable assessment cohort'}),
 spec({code:'usable_facility_rate',domain:'INFRASTRUCTURE',kind:'FACILITY',unit:'percent',dimensions:['category'],requiredDimensions:['category'],operation:'RATIO',numerator:'usable',denominator:'total',scale:100,description:'Usable facilities / inventory'}),
 spec({code:'capacity_utilisation',domain:'INFRASTRUCTURE',kind:'FACILITY',unit:'percent',dimensions:['category'],requiredDimensions:['category'],operation:'RATIO',numerator:'occupancy',denominator:'capacity',scale:100,description:'Occupancy / capacity; may exceed 100 percent'}),
 spec({code:'capacity_deficit',domain:'INFRASTRUCTURE',kind:'FACILITY',unit:'capacity_units',dimensions:['category'],requiredDimensions:['category'],operation:'GAP',numerator:'occupancy',denominator:'capacity',description:'Positive local occupancy beyond reported capacity; not normative required capacity'}),
 spec({code:'operational_device_rate',domain:'ICT',kind:'ICT_ASSET',unit:'percent',dimensions:['assetCategory'],requiredDimensions:['assetCategory'],operation:'RATIO',numerator:'operational',denominator:'inventory',scale:100,description:'Operational devices / inventory in selected category'}),
 spec({code:'faulty_device_rate',domain:'ICT',kind:'ICT_ASSET',unit:'percent',dimensions:['assetCategory'],requiredDimensions:['assetCategory'],operation:'RATIO',numerator:'faulty',denominator:'inventory',scale:100,description:'Faulty devices / inventory'}),
 spec({code:'connectivity_coverage',domain:'ICT',kind:'CONNECTIVITY',unit:'percent',dimensions:[],operation:'CONNECTED',numerator:'connected',scale:100,description:'Connected institutions / institutions with known connectivity; reporting coverage separate'}),
 spec({code:'connectivity_availability',domain:'ICT',kind:'CONNECTIVITY',unit:'percent',dimensions:[],operation:'RATIO',numerator:'availableMinutes',denominator:'observedMinutes',scale:100,description:'Available minutes / observed minutes'})
]);
export function metric(code:string){return metrics.find(m=>m.code===code);}
export type Filters=Readonly<Record<string,string>>;
export function validateFilters(m:MetricSpec,filters:Filters){
 for(const [k,v] of Object.entries(filters))if(!m.dimensions.includes(k)||typeof v!=='string'||!v.trim()||v.length>100)throw Error('INVALID_DIMENSION');
 for(const k of m.requiredDimensions??[])if(!filters[k])throw Error('REQUIRED_DIMENSION:'+k);
 if(m.kind==='WORKFORCE'&&!['HEADCOUNT','FTE'].includes(filters.measureUnit))throw Error('INVALID_MEASURE_UNIT');
 if(m.kind==='ENROLMENT'){
  if(filters.level&&!educationLevels.some(l=>l===filters.level)||filters.gradeCode&&!(filters.level?gradeMatchesLevel(filters.level,filters.gradeCode):[...regularGrades,...sneStages].includes(filters.gradeCode))||filters.sexCode&&!['M','F','UNKNOWN'].includes(filters.sexCode))throw Error('INVALID_ENROLMENT_DIMENSION');
 }
 // Unspecified learning area means whole-category deployment ONLY, never sum overlapping subject allocations.
}
const matched=(m:MetricSpec,f:AnalyticalFact,filters:Filters)=>f.kind===m.kind&&Object.entries(filters).every(([k,v])=>String(f.payload[k]??'')===v)&&(m.kind!=='WORKFORCE'||filters.learningAreaCode!==undefined||f.payload.learningAreaCode==null);
function number(v:Measure|boolean):Decimal|null{
 if(v==null||typeof v==='boolean')return null;
 try{const n=D(v);return n.isFinite()&&n.gte(0)?n:null;}catch{return null;}
}
export interface MetricResult {code:string;version:number;unit:string;status:'AVAILABLE'|'PARTIAL'|'UNAVAILABLE'|'SUPPRESSED';reason:string|null;value:string|null;numerator:string|null;denominator:string|null;reportingInstitutions:number;expectedInstitutions:number;coveragePercent:string|null;missingMeasureRows:number;factIds:string[];oldestObservation:string|null;latestObservation:string|null;completeness:'INSTITUTION_REPORTING_ONLY';}
export function calculate(m:MetricSpec,facts:readonly AnalyticalFact[],expectedIds:readonly string[],filters:Filters,policy:{minimumCoverage:number;minimumCohort:number|null}):MetricResult{
 validateFilters(m,filters);
 if(!Number.isFinite(policy.minimumCoverage)||policy.minimumCoverage<0||policy.minimumCoverage>100||policy.minimumCohort!==null&&(!Number.isSafeInteger(policy.minimumCohort)||policy.minimumCohort<1))throw Error('INVALID_POLICY');
 const expected=new Set(expectedIds),seen=new Set<string>(),reporting=new Set<string>(),used:AnalyticalFact[]=[];
 const nums:Decimal[]=[],dens:Decimal[]=[],gaps:Decimal[]=[];let missing=0;
 for(const f of facts){
  if(!expected.has(f.institutionId))throw Error('OUT_OF_SCOPE_FACT');
  if(!matched(m,f,filters))continue;
  if(seen.has(f.logicalKey))throw Error('DUPLICATE_LOGICAL_FACT');seen.add(f.logicalKey);
  if(!Number.isFinite(+f.observedAt))throw Error('INVALID_OBSERVATION');
  let n:Decimal|null,d:Decimal|null=null;
  if(m.operation==='CONNECTED'){n=typeof f.payload.connected==='boolean'?D(f.payload.connected?1:0):null;d=D(1);}
  else{n=number(f.payload[m.numerator]);if(m.denominator)d=number(f.payload[m.denominator]);}
  if(n===null||(m.denominator||m.operation==='CONNECTED')&&d===null){missing++;continue;}
  if(m.operation==='RATIO'&&m.code!=='teacher_coverage'&&m.code!=='capacity_utilisation'&&n.gt(d!))throw Error('INVALID_BOUNDED_RATIO');
  nums.push(n);if(d!==null)dens.push(d);
  if(m.operation==='GAP')gaps.push(Prisma.Decimal.max(n.minus(d!),0));
  reporting.add(f.institutionId);used.push(f);
 }
 const coverage=expected.size?D(reporting.size).mul(100).div(expected.size):null;
 const numerator=sum(nums),denominator=dens.length?sum(dens):null;
 let value:Decimal|null=null,reason:string|null=null,status:MetricResult['status']='AVAILABLE';
 if(!expected.size){status='UNAVAILABLE';reason='NO_EXPECTED_INSTITUTIONS';}
 else if(!used.length){status='UNAVAILABLE';reason='NO_VALID_MEASUREMENTS';}
 else if(coverage!.lt(policy.minimumCoverage)){status='UNAVAILABLE';reason='INSUFFICIENT_REPORTING_COVERAGE';}
 else if((m.operation==='RATIO'||m.operation==='CONNECTED')&&denominator!.isZero()){status='UNAVAILABLE';reason='ZERO_DENOMINATOR';}
 else{
  value=m.operation==='SUM'?numerator:m.operation==='GAP'?sum(gaps):numerator.mul(m.scale??1).div(denominator!);
  if(missing||reporting.size<expected.size){status='PARTIAL';reason='INCOMPLETE_REPORTING';}
 }
 // Conservative suppression: not a complete complementary-disclosure policy.
 if(policy.minimumCohort!==null&&used.length&&(m.operation==='SUM'?numerator:denominator??numerator).lt(policy.minimumCohort)){status='SUPPRESSED';reason='SMALL_COHORT';value=null;}
 const hide=status==='SUPPRESSED'||status==='UNAVAILABLE';
 const times=used.map(f=>+f.observedAt);
 return {code:m.code,version:m.version,unit:m.unit==='selected_measure'?filters.measureUnit:m.unit,status,reason,value:hide?null:value?.toFixed(6)??null,numerator:hide?null:numerator.toFixed(6),denominator:hide?null:denominator?.toFixed(6)??null,reportingInstitutions:reporting.size,expectedInstitutions:expected.size,coveragePercent:coverage?.toFixed(4)??null,missingMeasureRows:missing,factIds:hide?[]:used.map(f=>f.id).sort(),oldestObservation:hide||!times.length?null:new Date(Math.min(...times)).toISOString(),latestObservation:hide||!times.length?null:new Date(Math.max(...times)).toISOString(),completeness:'INSTITUTION_REPORTING_ONLY'};
}
