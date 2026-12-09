import {ArrayMinSize,ArrayMaxSize,IsArray,IsInt,Min,Max,IsString,Length,IsIn,IsOptional,Matches,ValidateNested} from 'class-validator';
import {Type} from 'class-transformer';
import {BadRequestException,ConflictException} from '@nestjs/common';
import {regularGrades,sneStages} from './domain/education-levels';
import {simulatePolicy,policyDigest,type Plan,type Policy,type PortfolioBaseline} from './domain/policy-simulation';
import type {BaselineQuery} from './workspace-scenario-baseline';
class PolicyAlternative implements Plan{
 @IsString() @Length(3,100) name:string;
 @IsInt() @Min(-5000) @Max(10000) enrolmentGrowthBps:number;
 @IsInt() @Min(-5000) @Max(10000) staffGrowthBps:number;
 @IsInt() @Min(-5000) @Max(10000) facilityGrowthBps:number;
 @IsInt() @Min(0) @Max(1000000000000) staffBudgetKes:number;
 @IsInt() @Min(0) @Max(1000000000000) facilityBudgetKes:number;
 @IsInt() @Min(0) @Max(1000000) maxHires:number;
 @IsInt() @Min(0) @Max(1000000) maxTransfers:number;
 @IsInt() @Min(0) @Max(1000000) maxSeats:number;
 @IsInt() @Min(1) @Max(10000000) hireCostKes:number;
 @IsInt() @Min(1) @Max(10000000) transferCostKes:number;
 @IsInt() @Min(1) @Max(10000000) seatCostKes:number;
}
export class PolicyInput implements Policy{
 @IsIn([...regularGrades,...sneStages]) gradeCode:string;
 @IsIn(['M','F','UNKNOWN']) sexCode:string;
 @IsString() @Length(1,80) staffCategory:string;
 @IsString() @Length(1,80) facilityCategory:string;
 @IsInt() @Min(1) @Max(5) years:number;
 @IsInt() @Min(0) @Max(1000000000000) budgetKes:number;
 @IsInt() @Min(0) @Max(5000) growthStressBps:number;
 @IsInt() @Min(0) @Max(5000) costStressBps:number;
 @IsArray() @ArrayMinSize(2) @ArrayMaxSize(4) @ValidateNested({each:true}) @Type(()=>PolicyAlternative) alternatives:PolicyAlternative[];
 @IsOptional() @Matches(/^[a-f0-9]{64}$/) expectedBaselineDigest?:string;
}
type Scope={rootId:string;periodId:string;publicationVersion:number;purpose:string};
export async function evaluatePolicy(q:Scope&PolicyInput,load:(q:BaselineQuery)=>Promise<PortfolioBaseline[keyof PortfolioBaseline]>){
 if(![...regularGrades,...sneStages].includes(q.gradeCode)||!['M','F','UNKNOWN'].includes(q.sexCode)||[q.staffCategory,q.facilityCategory].some(x=>typeof x!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(x)))throw new BadRequestException('Exact cohort and category codes required');
 const base={rootId:q.rootId,periodId:q.periodId,publicationVersion:q.publicationVersion,purpose:q.purpose};
 const enrolment=await load({...base,domain:'LEARNERS',mode:'ENROLMENT',metric:'reported_enrolment',dimensions:JSON.stringify({gradeCode:q.gradeCode,sexCode:q.sexCode})});
 const staffing=await load({...base,domain:'WORKFORCE',mode:'STAFFING',metric:'teacher_coverage',dimensions:JSON.stringify({staffCategory:q.staffCategory,measureUnit:'HEADCOUNT'})});
 const facilities=await load({...base,domain:'INFRASTRUCTURE',mode:'FACILITIES',metric:'capacity_utilisation',dimensions:JSON.stringify({category:q.facilityCategory})});
 const baseline={enrolment,staffing,facilities},baselineDigest=policyDigest(baseline);
 if(q.expectedBaselineDigest&&q.expectedBaselineDigest!==baselineDigest)throw new ConflictException('Policy baseline changed');
 const policy={years:q.years,budgetKes:q.budgetKes,growthStressBps:q.growthStressBps,costStressBps:q.costStressBps,alternatives:q.alternatives};
 let result;try{result=simulatePolicy(baseline,policy);}catch{throw new BadRequestException('Invalid or unverifiable policy constraints');}
 return {...result,...base,policy,cohorts:{enrolment:{gradeCode:q.gradeCode,sexCode:q.sexCode},staffing:{staffCategory:q.staffCategory,measureUnit:'HEADCOUNT'},facilities:{category:q.facilityCategory}},sourceDigests:{enrolment:enrolment.lineageDigest,staffing:staffing.lineageDigest,facilities:facilities.lineageDigest},synthetic:true,limitations:['Selected grade and sex cell only, not total enrolment. Staff establishment and facility occupancy are independent assumptions, not inferred from enrolment.','Uniform one-time unit costs in KES; no recurrent payroll, inflation, procurement, location or subject-specialisation constraints.','Growth trajectories are conditional arithmetic, not statistically validated forecasts or causal impact estimates.','Fixed allocations are designed for joint stress; sensitivity cases never reoptimise. No resource movement or spending is authorised.']};
}
