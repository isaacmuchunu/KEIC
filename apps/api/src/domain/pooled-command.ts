import {createHmac,randomUUID} from 'node:crypto';
import {Prisma,PrismaClient} from '@prisma/client';
export type PoolOperation='resource.read'|'notifications.list'|'notifications.ack'|'intake.own_status';
export type CommandArgs=Record<string,string|number>;
export type Challenge={db:string;pid:string;tx:string};
export type Envelope={envelope:string;signature:string};
export function signCommand(key:Buffer,challenge:Challenge,verifiedActor:string,op:PoolOperation,args:CommandArgs,now=Math.floor(Date.now()/1000)):Envelope{
 if(key.length!==32||!verifiedActor||!challenge.db||!/^\d+$/.test(challenge.pid)||!/^\d+$/.test(challenge.tx)||!Number.isSafeInteger(now))throw Error('Invalid command identity');
 const envelope=JSON.stringify({aud:'keic-pooled-v1',...challenge,actor:verifiedActor,op,args,iat:now,exp:now+30,requestId:randomUUID()});
 if(Buffer.byteLength(envelope)>12000)throw Error('Command too large');
 return {envelope,signature:createHmac('sha256',key).update(envelope).digest('hex')};
}
export async function challenge(tx:Prisma.TransactionClient){
 const [c]=await tx.$queryRaw<Challenge[]>`SELECT current_database() AS db,pg_backend_pid()::text AS pid,pg_current_xact_id()::text AS tx`;
 if(!c)throw Error('Missing database challenge');return c;
}
export async function executeSigned(tx:Prisma.TransactionClient,c:Envelope){
 const [r]=await tx.$queryRaw<{result:Prisma.JsonValue}[]>`SELECT keic_reporting.pooled_command(${c.envelope},${c.signature}) AS result`;
 return r.result;
}
/** The trusted authentication boundary supplies verifiedActor; never accept it from a request body.
 * Sign only reviewed operation arguments. A production signer must be independently protected.
 */
export async function runPooledCommand(db:PrismaClient,key:Buffer,verifiedActor:string,op:PoolOperation,args:CommandArgs){
 return db.$transaction(async tx=>executeSigned(tx,signCommand(key,await challenge(tx),verifiedActor,op,args)),{isolationLevel:'ReadCommitted',timeout:10000,maxWait:5000});
}
