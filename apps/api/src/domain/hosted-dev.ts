// Synthetic environment binding, NOT a substitute for database-level isolation.
import {createHash} from 'node:crypto';
import type {PrismaClient,Prisma} from '@prisma/client';
import {assertDevelopmentRuntime,isHostedDev,assertDatabaseIdentity} from './runtime-boundary';
export const markerId='keic-hosted-dev-binding-v1';
export function hostedBinding(env:NodeJS.ProcessEnv){
 if(!/^[a-f0-9]{64}$/.test(env.KEIC_HOSTED_DEV_TOKEN??''))throw Error('Hosted development binding required');
 return createHash('sha256').update('KEIC_HOSTED_DEV_V1:').update(env.KEIC_HOSTED_DEV_TOKEN!).digest('hex');
}
export async function checkHostedBinding(db:PrismaClient|Prisma.TransactionClient,env:NodeJS.ProcessEnv){
 const marker=await db.auditEvent.findUnique({where:{id:markerId},select:{actor:true,action:true,target:true,detail:true}});
 const d=marker?.detail as {binding?:unknown;synthetic?:unknown}|null|undefined;
 if(marker?.actor!=='SYSTEM:HOSTED-DEV'||marker.action!=='hosted.dev.bind'||marker.target!=='postgres'||d?.synthetic!==true||d.binding!==hostedBinding(env))throw Error('Hosted development database binding mismatch; run db:verify on a fresh database');
 const [data]=await db.$queryRaw<{found:boolean}[]>`SELECT EXISTS(SELECT 1 FROM public."ImportBatch" WHERE NOT synthetic) OR EXISTS(SELECT 1 FROM public."DataPublication" WHERE NOT synthetic) OR EXISTS(SELECT 1 FROM public."Institution" WHERE code NOT LIKE 'DEMO-%') OR EXISTS(SELECT 1 FROM public."DataSource" WHERE code NOT LIKE 'DEMO-%') AS found`;
 if(!data||data.found)throw Error('Hosted synthetic development contains non-synthetic data');
}
export async function assertHostedDevDatabase(db:PrismaClient,env:NodeJS.ProcessEnv){
 const runtime=assertDevelopmentRuntime(env);
 if(!isHostedDev(env))throw Error('Hosted profile required');
 const [actual]=await db.$queryRaw<{name:string;schema:string}[]>`SELECT current_database() AS name,current_schema() AS schema`;
 assertDatabaseIdentity(runtime.databaseName,actual);
 await checkHostedBinding(db,env);
}
