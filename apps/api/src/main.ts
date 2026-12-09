import 'reflect-metadata';
import 'dotenv/config';
import type {NestExpressApplication} from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import {SecurityAuditFilter} from './security-audit';
import {PrismaService} from './prisma.service';
async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useBodyParser('json',{limit:'400kb'});
  app.useGlobalFilters(new SecurityAuditFilter(app.get(PrismaService)));
  app.setGlobalPrefix('api/v1');
  app.enableCors({origin: process.env.CORS_ORIGIN || 'http://localhost:5173'});
  app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));
  const config = new DocumentBuilder().setTitle('KEIC API').setVersion('0.1').addBearerAuth().build();
  SwaggerModule.setup('docs',app,SwaggerModule.createDocument(app,config));
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT || 3000));
}
void bootstrap();
