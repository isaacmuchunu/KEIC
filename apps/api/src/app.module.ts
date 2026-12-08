import {Module,Controller,Get} from '@nestjs/common';
import {PrismaService} from './prisma.service';
import {AuthGuard,AccessService} from './auth';
import {IdentityController} from './identity';
import {IntelligenceController} from './intelligence';
import {RegistryController} from './registry';
@Controller('health')
class HealthController {@Get() health(){return {status:'ok'};}}
@Module({controllers:[HealthController,IdentityController,RegistryController,IntelligenceController],providers:[PrismaService,AuthGuard,AccessService]})
export class AppModule {}
