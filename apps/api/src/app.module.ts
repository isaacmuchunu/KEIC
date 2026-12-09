import {Module,Controller,Get,ServiceUnavailableException,Header} from '@nestjs/common';
import {PrismaService} from './prisma.service';
import {isHostedDev} from './domain/runtime-boundary';
import {AuthGuard,AccessService} from './auth';
import {IdentityController} from './identity';
import {IntelligenceController,IntelligenceService} from './intelligence';
import {RegistryController} from './registry';
import {AcademicController,SourceController} from './reference';
import {IngestionController,IngestionService} from './ingestion';
import {PublicationController,PublicationService} from './publication';
import {AdvancedIntelligenceController,AdvancedIntelligenceService} from './advanced-intelligence';
import {GeographicIntelligenceController,GeographicIntelligenceService} from './geographic-intelligence';
import {DashboardController,DashboardService} from './dashboard';
import {RiskController,RiskService} from './risk';
import {AnomalyController,AnomalyService} from './anomaly';
import {RiskCaseController,RiskCaseService} from './risk-cases';
import {RiskPriorityController,RiskPriorityService} from './risk-priority';
import {RiskFeedbackController,RiskFeedbackService} from './risk-feedback';
import {InterventionController,InterventionService} from './interventions';
import {InterventionExecutionController,InterventionExecutionService} from './intervention-execution';
import {InterventionOutcomeController,InterventionOutcomeService} from './intervention-outcomes';
import {InterventionGeographyController,InterventionGeographyService} from './intervention-geography';
import {WorkspaceController,WorkspaceService} from './workspace';
import {AdminController} from './admin';
@Controller('health')
class HealthController {
 constructor(private db:PrismaService){}
 @Get() @Header('Cache-Control','no-store') health(){return {status:'ok'};}
 @Get('ready') @Header('Cache-Control','no-store') async ready(){try{await this.db.$queryRaw`SELECT 1`;await this.db.institution.count({where:{id:'00000000-0000-0000-0000-000000000000'}});const parser=process.env.KEIC_ANALYTICS_URL;if(parser){const r=await fetch(new URL('/health',parser),{redirect:'error',signal:AbortSignal.timeout(2000)});if(!r.ok)throw Error();}return {status:'ready',synthetic:true,productionEnabled:false,identityConfigured:!!process.env.OIDC_ISSUER,parserConfigured:!!parser,...(isHostedDev(process.env)?{databaseProfile:'PRISMA_HOSTED_DEV',databaseRoleIsolation:false}:{})};}catch{throw new ServiceUnavailableException('Required dependency unavailable');}}
}
@Module({controllers:[HealthController,IdentityController,RegistryController,IntelligenceController,AcademicController,SourceController,IngestionController,AdminController,PublicationController,AdvancedIntelligenceController,GeographicIntelligenceController,DashboardController,RiskController,AnomalyController,RiskCaseController,RiskPriorityController,RiskFeedbackController,InterventionController,InterventionExecutionController,InterventionOutcomeController,InterventionGeographyController,WorkspaceController],providers:[PrismaService,AuthGuard,AccessService,IngestionService,PublicationService,IntelligenceService,AdvancedIntelligenceService,GeographicIntelligenceService,DashboardService,RiskService,AnomalyService,RiskCaseService,RiskPriorityService,RiskFeedbackService,InterventionService,InterventionExecutionService,InterventionOutcomeService,InterventionGeographyService,WorkspaceService]})
export class AppModule {}
