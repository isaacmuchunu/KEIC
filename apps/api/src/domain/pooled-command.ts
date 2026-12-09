import {createHmac,randomUUID} from 'node:crypto';
import {Prisma,PrismaClient} from '@prisma/client';
export type PoolOperation='qa.register'|'report.register'|'scenario.register'|'model.register'|'registry.register'|'registry.restrict'|'identity.me'|'identity.assignments'|'resource.read'|'notifications.list'|'notifications.ack'|'intake.own_status';
export type CommandArgs=Record<string,string|number>;
export type Challenge={db:string;pid:string;tx:string};
export type VerifiedIdentity={issuer:string;subject:string;expiresAt:number};
export type Envelope={envelope:string;signature:string};
export function signCommand(key:Buffer,challenge:Challenge,identity:VerifiedIdentity,op:PoolOperation,args:CommandArgs,now=Math.floor(Date.now()/1000)):Envelope{
 if(key.length!==32||!identity.issuer||!identity.subject||!Number.isSafeInteger(identity.expiresAt)||identity.expiresAt<=now||!challenge.db||!/^\d+$/.test(challenge.pid)||!/^\d+$/.test(challenge.tx)||!Number.isSafeInteger(now))throw Error('Invalid command identity');
 const envelope=JSON.stringify({aud:'keic-pooled-v1',...challenge,issuer:identity.issuer,subject:identity.subject,op,args,iat:now,exp:Math.min(now+30,identity.expiresAt),requestId:randomUUID()});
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
/** The trusted authentication boundary supplies the verified token identity; never accept it from a request body.
 * Sign only reviewed operation arguments. A production signer must be independently protected.
 */
export async function runPooledCommand(db:PrismaClient,key:Buffer,identity:VerifiedIdentity,op:PoolOperation,args:CommandArgs){
 return db.$transaction(async tx=>executeSigned(tx,signCommand(key,await challenge(tx),identity,op,args)),{isolationLevel:'ReadCommitted',timeout:10000,maxWait:5000});
}
