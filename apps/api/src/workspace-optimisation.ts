import {IsInt,Min,Max,Matches,IsUUID,IsString,Length} from 'class-validator';
import {BadRequestException,ConflictException} from '@nestjs/common';
import {optimise,type AllocationPolicy} from './domain/optimisation';
import {ScenarioMode} from './workspace-scenarios';
import {digest} from './workspace-scenario-baseline';
import type {Baseline} from './domain/scenario';
export class OptimisationInput extends ScenarioMode implements AllocationPolicy{
 @IsInt() @Min(0) @Max(1000000000000) budgetKes:number;
 @IsInt() @Min(0) @Max(1000000) maxAddedUnits:number;
 @IsInt() @Min(0) @Max(1000000) maxTransferredUnits:number;
 @IsInt() @Min(-5000) @Max(10000) growthBps:number;
 @IsInt() @Min(0) @Max(5000) growthStressBps:number;
 @IsInt() @Min(0) @Max(5000) costStressBps:number;
 @IsInt() @Min(1) @Max(10000000) unitCostKes:number;
 @IsInt() @Min(0) @Max(10000000) transferCostKes:number;
 @Matches(/^[a-f0-9]{64}$/) baselineDigest:string;
}
export class OptimisationSave extends OptimisationInput{
 @IsString() @Length(5,120) title:string;
 @IsUUID() requestId:string;
 @Matches(/^[a-f0-9]{64}$/) proposalDigest:string;
}
export function evaluateAllocation(b:Baseline,q:AllocationPolicy&{baselineDigest:string}){
 if(digest(b)!==q.baselineDigest)throw new ConflictException('Baseline changed');
 const {budgetKes,maxAddedUnits,maxTransferredUnits,growthBps,growthStressBps,costStressBps,unitCostKes,transferCostKes}=q;
 const policy={budgetKes,maxAddedUnits,maxTransferredUnits,growthBps,growthStressBps,costStressBps,unitCostKes,transferCostKes};
 try{const output=optimise(b,policy);return {...output,policy,baselineDigest:q.baselineDigest,proposalDigest:digest({policy,output,baselineDigest:q.baselineDigest}),synthetic:true};}catch{throw new BadRequestException('Invalid or unverifiable allocation constraints');}
}
