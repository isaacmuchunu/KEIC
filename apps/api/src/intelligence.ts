import { Controller, Get, Query, Req, UseGuards, Injectable, ForbiddenException, BadRequestException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Min, Max, Matches } from 'class-validator';
import { Type } from 'class-transformer';
import { Domain, Level, Quality } from '@prisma/client';
import { PrismaService } from './prisma.service';
import { AuthGuard, AccessService } from './auth';
export class IndicatorQuery {
  @IsEnum(Domain) domain: Domain;
  @Matches(/^[a-z][a-z0-9_]{1,63}$/) metric:string;
  @Type(()=>Number) @IsInt() @Min(2000) @Max(2100) year:number;
  @Type(()=>Number) @IsInt() @Min(1) @Max(3) term:number;
  @IsOptional() @IsUUID() jurisdictionId?:string;
  @IsOptional() @IsEnum(Level) level?:Level;
  @IsString() purpose:string;
}
@Injectable()
export class IntelligenceService {
  constructor(private db:PrismaService,private access:AccessService){}
  async overview(actor:string,q:IndicatorQuery){
    let ids=await this.access.scope(actor,q.domain,'indicator:read',q.purpose);
    if(q.jurisdictionId){
      if(!ids.includes(q.jurisdictionId))throw new ForbiddenException();
      const sub=await this.access.descendants(q.jurisdictionId);
      ids=ids.filter(id=>sub.includes(id));
    }
    const rows=await this.db.indicator.findMany({where:{domain:q.domain,metric:q.metric,year:q.year,term:q.term,quality:Quality.VALIDATED,snapshot:{quality:Quality.VALIDATED,synthetic:true},institution:{jurisdictionId:{in:ids},...(q.level?{level:q.level}:{})}},include:{snapshot:true},orderBy:[{snapshot:{observedAt:'desc'}},{snapshot:{importedAt:'desc'}},{id:'desc'}]});
    // Select latest accepted snapshot per institution; never sum revisions.
    const current=[...new Map(rows.slice().reverse().map(r=>[r.institutionId,r])).values()];
    const isRatio=current.some(r=>r.denominator!==null);
    if(isRatio&&current.some(r=>r.denominator===null||r.denominator<=0||r.numerator>r.denominator))throw new BadRequestException('Incompatible indicator denominators');
    const numerator=current.reduce((s,r)=>s+r.numerator,0);
    const denominator=isRatio?current.reduce((s,r)=>s+(r.denominator??0),0):null;
    const expected=await this.db.institution.count({where:{jurisdictionId:{in:ids},...(q.level?{level:q.level}:{})}});
    const result={value:current.length?(isRatio?100*numerator/denominator!:numerator):null,numerator:current.length?numerator:null,denominator,reportingInstitutions:current.length,expectedInstitutions:expected,synthetic:true,sourceSnapshotIds:[...new Set(current.map(r=>r.snapshotId))],latestObservedAt:current.length?new Date(Math.max(...current.map(r=>+r.snapshot.observedAt))):null};
    await this.db.auditEvent.create({data:{actor,action:'indicator.read',target:q.metric,detail:{domain:q.domain,year:q.year,term:q.term,purpose:q.purpose,jurisdictionId:q.jurisdictionId??null}}});
    return result;
  }
}
@ApiTags('intelligence') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('intelligence')
export class IntelligenceController {
  constructor(private service:IntelligenceService){}
  @Get('overview') overview(@Req() req:{actor:string},@Query() q:IndicatorQuery){return this.service.overview(req.actor,q);}
}
