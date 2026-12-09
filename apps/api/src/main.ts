import 'reflect-metadata';
import 'dotenv/config';
import {randomUUID} from 'node:crypto';
import type {NestExpressApplication} from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import {SecurityAuditFilter} from './security-audit';
import {PrismaService} from './prisma.service';
import {assertDevelopmentRuntime,isHostedDev} from './domain/runtime-boundary';
async function bootstrap() {
  assertDevelopmentRuntime(process.env);
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useBodyParser('json',{limit:'400kb'});
  app.use((req:any,res:any,next:()=>void)=>{const requestId=randomUUID(),start=process.hrtime.bigint();req.keicRequestId=requestId;res.setHeader('X-Request-ID',requestId);res.on('finish',()=>console.log(JSON.stringify({component:'api',requestId,method:req.method,route:typeof req.route?.path==='string'?req.route.path:'unmatched',status:res.statusCode,durationMs:Math.round(Number(process.hrtime.bigint()-start)/1e6)})));next();});
  app.useGlobalFilters(new SecurityAuditFilter(app.get(PrismaService)));
  app.setGlobalPrefix('api/v1');
  app.enableCors({origin: process.env.CORS_ORIGIN || 'http://localhost:5173'});
  app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));
  const config = new DocumentBuilder().setTitle('KEIC API').setVersion('0.1').addBearerAuth().build();
  if(process.env.NODE_ENV!=='production')SwaggerModule.setup('docs',app,SwaggerModule.createDocument(app,config));
  app.enableShutdownHooks();
  if(isHostedDev(process.env))await app.listen(Number(process.env.PORT || 3000),'127.0.0.1');else await app.listen(Number(process.env.PORT || 3000));
}
void bootstrap().catch(()=>{console.error('KEIC API startup refused or failed; sensitive details omitted.');process.exitCode=1;});
