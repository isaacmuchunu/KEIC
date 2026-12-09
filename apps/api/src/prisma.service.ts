import {assertSyntheticApiRole} from './domain/service-role';
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {assertDevelopmentRuntime,assertDatabaseIdentity,isHostedDev} from './domain/runtime-boundary';
import {assertHostedDevDatabase} from './domain/hosted-dev';
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(){ const runtime=assertDevelopmentRuntime(process.env);await this.$connect();try{const [identity]=await this.$queryRaw<{name:string;schema:string}[]>`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(runtime.databaseName,identity);if(isHostedDev(process.env)){await assertHostedDevDatabase(this,process.env);console.warn('PRISMA_HOSTED_DEV: shared provider database identity; synthetic data only.');}else await assertSyntheticApiRole(this);}catch(e){await this.$disconnect();throw e;} }
  async onModuleDestroy(){ await this.$disconnect(); }
}
