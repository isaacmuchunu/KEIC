import {Controller,Get,UseGuards,ServiceUnavailableException} from '@nestjs/common';
import {ApiTags,ApiBearerAuth} from '@nestjs/swagger';
import {AuthGuard} from './auth';
@ApiTags('intelligence') @ApiBearerAuth() @UseGuards(AuthGuard)
@Controller('intelligence')
export class IntelligenceController {
 @Get('overview') overview(){throw new ServiceUnavailableException('Governed indicator service is scheduled for E08/E09; legacy aggregation disabled');}
}
