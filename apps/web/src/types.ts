import type {Feature,FeatureCollection,Polygon,MultiPolygon} from 'geojson';
export type Tier='NATIONAL'|'REGION'|'COUNTY'|'SUBCOUNTY'|'INSTITUTION';
export type Domain='LEARNERS'|'WORKFORCE'|'LEARNING'|'INFRASTRUCTURE'|'ICT';
export interface Area{id:string;code:string;name:string;tier:Tier}
export interface Grant{domain:Domain;purpose:string;permissions:string[]}
export interface Context{id:string;role:string;roleName:string;organisation:string;organisationName:string;root:Area;grants:Grant[];validUntil:string|null}
export interface Period{id:string;code:string;year:number;term:number;startsAt:string;endsAt:string}
export interface Metric{code:string;domain:Domain;unit:string;version:number;dimensions:string[];requiredDimensions?:string[];description:string}
export interface Bootstrap{actorId:string;contexts:Context[];periods:Period[];publications:{version:number;createdAt:string}[];metrics:Metric[];synthetic:boolean}
export interface Stats{value:string|null;unit:string;status:'AVAILABLE'|'PARTIAL'|'UNAVAILABLE'|'SUPPRESSED';reason:string|null;reportingInstitutions:number;expectedInstitutions:number;coveragePercent:string|null;numerator:string|null;denominator:string|null;missingMeasureRows:number}
export interface Item extends Area{statistics:Stats;geometryStatus:string;proxy:boolean|null;drillable:boolean}
export type GeometryFeature=Feature<Polygon|MultiPolygon,{id:string;name:string;geometryStatus:string;proxy?:boolean;value?:string|null;status?:string;[key:string]:unknown}>;
export interface GeographicReport{kind:'GEOGRAPHIC';geometryMode?:'FULL'|'NONE';root:Area;groupBy:Tier;total:Stats;items:Item[];geometry:FeatureCollection<Polygon|MultiPolygon,GeometryFeature['properties']>;rootGeometry:GeometryFeature|null;geometryCoverage:{expected:number;available:number;missingOrInvalid:number};legend:{breaks:string[];unit:string;missingCount:number;partialCount:number};unmappedInstitutionCount:number;disclaimer:string;synthetic:boolean}
export interface SchoolReport{kind:'INSTITUTION';root:Area;total:Stats;synthetic:boolean}
export type Report=GeographicReport|SchoolReport;
export interface Query{geometryMode?:'FULL'|'NONE';rootId:string;periodId:string;publicationVersion:number;domain:Domain;purpose:string;metric:string;dimensions:string}

export type SectionName='priority'|'interventions'|'freshness';
export interface Priority{activeCount:number;overdueCount:number;truncated?:boolean;items:{id:string;institution:{name:string}|null;rule:string;severity:string;state:string;assigned:boolean;overdue:boolean;reviewDueAt:string|null}[]}
export interface Counts{total:number;states:Record<string,number>;overdueTasks:number;acceptedCurrentOutcomes:number;estimatedApprovedCost:string}
export interface Interventions{total:Counts;items:{id:string;name:string;statistics:Counts}[]}
export interface Freshness{asOf:string;sources:{sourceCode:string;refreshHours:number|null;oldestObservedAt:string;latestObservedAt:string;reportingInstitutions:number;status:string;ageHours:number|null}[]}
export type SectionResult=Priority|Interventions|Freshness;
export type SectionResponse={section:SectionName;root:Area;result:SectionResult;synthetic:boolean};
