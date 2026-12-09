import {assertSyntheticApiRole} from './domain/service-role';
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {assertSyntheticRuntime,assertDatabaseIdentity} from './domain/runtime-boundary';
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(){ const runtime=assertSyntheticRuntime(process.env);await this.$connect();try{const [identity]=await this.$queryRaw<{name:string;schema:string}[]>`SELECT current_database() AS name,current_schema() AS schema`;assertDatabaseIdentity(runtime.databaseName,identity);await assertSyntheticApiRole(this);}catch(e){await this.$disconnect();throw e;} }
  async onModuleDestroy(){ await this.$disconnect(); }
}
