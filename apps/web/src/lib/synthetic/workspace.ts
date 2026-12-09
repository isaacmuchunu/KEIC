// Browser-only synthetic fixtures. Never import from an authenticated application entry.
import type {Bootstrap,Context,Area} from '../../types';
const roots:Record<string,Area>={hoi:{id:'school',name:'Demonstration school',code:'DEMO-SCHOOL',tier:'INSTITUTION'},national:{id:'kenya',name:'Kenya',code:'DEMO-KE',tier:'NATIONAL'},county:{id:'kiambu',name:'Kiambu',code:'DEMO-22',tier:'COUNTY'},subcounty:{id:'kikuyu',name:'Kikuyu',code:'DEMO-KIKUYU',tier:'SUBCOUNTY'},tsc:{id:'kiambu',name:'Kiambu',code:'DEMO-22',tier:'COUNTY'}};
export function fixtureBootstrap(role:string):Bootstrap{
const root=roots[role];if(!root)throw Error('Unknown browser fixture role');
const context:Context={id:role,role:'DEMO-'+role.toUpperCase(),roleName:role==='hoi'?'Head of institution':role==='tsc'?'TSC County Director':role==='national'?'National officer':role==='county'?'County Director of Education':'Sub-County Director of Education',organisation:'DEMO-MOE',organisationName:'Synthetic organisation',root,grants:[{domain:role==='tsc'?'WORKFORCE':'LEARNERS',purpose:'DEMO',permissions:role==='hoi'?['indicator:read','source:read','risk:case:read','risk:case:work','intervention:read','intervention:draft','import:read','import:create','risk:rule:read','risk:rule:draft','qa:read','qa:respond','report:read','report:draft','report:export','forecast:read','model:read','model:draft','scenario:read','scenario:draft']:['indicator:geographic:read','source:read','risk:case:geographic:read','intervention:geographic:read',...(role==='tsc'?['scenario:read','scenario:institution:read','scenario:draft','scenario:optimise']:[])]}],validUntil:null};
return {actorId:'test-only',contexts:[context],periods:[{id:'p',code:'DEMO-TERM',year:2026,term:1,startsAt:'2026-01-01',endsAt:'2026-04-01'}],publications:[{version:1,createdAt:'2026-02-01'},{version:2,createdAt:'2026-03-01'}],metrics:[{code:'reported_enrolment',domain:'LEARNERS',unit:'learners',version:1,description:'Reported enrolment',dimensions:[]},{code:'attendance_rate',domain:'LEARNERS',unit:'percent',version:1,description:'Attendance',dimensions:[]},{code:'teacher_coverage',domain:'WORKFORCE',unit:'percent',version:1,description:'Staffing coverage',dimensions:['staffCategory','measureUnit'],requiredDimensions:['staffCategory','measureUnit']}],synthetic:true};
}

export const areas={kenya:{id:'kenya',code:'DEMO-KE',name:'Kenya',tier:'NATIONAL'},kiambu:{id:'kiambu',code:'DEMO-22',name:'Kiambu',tier:'COUNTY'},nairobi:{id:'nairobi',code:'DEMO-47',name:'Nairobi',tier:'COUNTY'},kikuyu:{id:'kikuyu',code:'DEMO-KIKUYU',name:'Kikuyu',tier:'SUBCOUNTY'},school:{id:'school',code:'DEMO-SCHOOL',name:'Demonstration school',tier:'INSTITUTION'}};
const stat=(v:number)=>({value:String(v),unit:'learners',status:'AVAILABLE',reason:null,reportingInstitutions:1,expectedInstitutions:1,coveragePercent:'100',numerator:String(v),denominator:null,missingMeasureRows:0});
const feature=(a:any,n:number)=>({type:'Feature',id:a.id,properties:{id:a.id,name:a.name,geometryStatus:'PROXY',proxy:true,value:'100',status:'AVAILABLE'},geometry:{type:'Polygon',coordinates:[[[36+n*.1,-.1],[36+n*.1+.08,-.1],[36+n*.1+.08,0],[36+n*.1,-.1]]]}});
export function fixtureReport(root:string,v:number,geometryMode:'FULL'|'NONE'='FULL'){
 if(root==='school')return {kind:'INSTITUTION',root:areas.school,total:stat(v),synthetic:true};
 const a=areas[root as keyof typeof areas];if(!a)throw Error('Unknown fixture area');const child=root==='kenya'?[areas.kiambu,areas.nairobi]:root==='kiambu'?[areas.kikuyu]:[areas.school];
 const groupBy=child[0].tier;const fs=geometryMode==='NONE'?[]:child.filter(c=>c.tier!=='INSTITUTION').map(feature);
 return {kind:'GEOGRAPHIC',geometryMode,root:a,groupBy,total:stat(v),items:child.map(c=>({...c,statistics:stat(v),geometryStatus:c.tier==='INSTITUTION'?'NOT_APPLICABLE':'PROXY',proxy:true,drillable:c.tier!=='INSTITUTION'})),geometry:{type:'FeatureCollection',features:fs},rootGeometry:root==='kenya'||geometryMode==='NONE'?null:feature(a,0),geometryCoverage:{expected:fs.length,available:fs.length,missingOrInvalid:0},legend:{breaks:['100','200'],unit:'learners',missingCount:0,partialCount:0},unmappedInstitutionCount:0,disclaimer:'Test-only geometry',synthetic:true};
}

export function fixtureAllowedRoots(role:string){return role==='hoi'?['school']:role==='national'?['kenya','kiambu','nairobi','kikuyu','school']:role==='county'||role==='tsc'?['kiambu','kikuyu','school']:role==='subcounty'?['kikuyu','school']:[];}
export const fixtureValues:Record<string,number>={kenya:1000,kiambu:200,nairobi:300,kikuyu:100,school:100};
export const fixtureToken='browser-test-only';
export function fixtureSection(root:string,section:string){
 const area=areas[root as keyof typeof areas];if(!area)throw Error('Unknown fixture area');
 const counts={total:1,states:{IN_PROGRESS:1},overdueTasks:1,acceptedCurrentOutcomes:0,estimatedApprovedCost:'800.00'};
 const result=section==='priority'?{activeCount:1,overdueCount:1,items:[{id:'demo-case',institution:{name:'Demonstration school'},rule:'Synthetic staffing review',severity:'HIGH',state:'OPEN',assigned:true,overdue:true,reviewDueAt:'2026-02-10T00:00:00Z'}]}:section==='interventions'?{total:counts,items:[]} : section==='freshness'?{asOf:'2026-03-01T00:00:00Z',sources:[{sourceCode:'DEMO-ENROLMENT',refreshHours:24,oldestObservedAt:'2026-02-01T00:00:00Z',latestObservedAt:'2026-02-01T00:00:00Z',reportingInstitutions:1,status:'STALE',ageHours:672}]}:null;
 if(!result)throw Error('Unknown fixture section');
 return {section,root:area,result,synthetic:true};
}
