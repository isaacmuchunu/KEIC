import {BadRequestException,Body,Controller,DynamicModule,ForbiddenException,Headers,Inject,Module,Post,ServiceUnavailableException,UnauthorizedException} from '@nestjs/common';
import {jwtVerify,type JWTVerifyGetKey} from 'jose';
import type {CommandArgs,PoolOperation,VerifiedIdentity} from './domain/pooled-command';
const GATEWAY=Symbol('KEIC_ISOLATED_GATEWAY');
type Gateway={verify:(header:unknown)=>Promise<VerifiedIdentity>;execute:(identity:VerifiedIdentity,op:PoolOperation,args:CommandArgs)=>Promise<unknown>};
const own=(x:object,k:string)=>Object.prototype.hasOwnProperty.call(x,k);
function record(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==='object'&&!Array.isArray(x);}
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const bounded=(v:unknown,n:number)=>typeof v==='string'&&v.length>0&&v.length<=n;
const version=(v:unknown)=>typeof v==='number'&&Number.isInteger(v)&&v>0&&v<=2147483647;
export function parsePoolCommand(body:unknown):{op:PoolOperation;args:CommandArgs}{
 if(!record(body)||Object.keys(body).length!==2||!own(body,'op')||!own(body,'args')||!record(body.args)||typeof body.op!=='string')throw new BadRequestException('Invalid command');
 const a=body.args,keys=Object.keys(a);
 if(['identity.me','identity.assignments','notifications.list'].includes(body.op)&&keys.length===0)return {op:body.op as PoolOperation,args:{}};
 if(['notifications.ack','intake.own_status'].includes(body.op)&&keys.length===1&&uuid(a.id))return {op:body.op as PoolOperation,args:{id:a.id as string}};
 const scopeKeys=['assignmentId','rootId','periodId','domain','purpose'];
 const scopeValid=scopeKeys.every(k=>own(a,k))&&[a.assignmentId,a.rootId,a.periodId].every(uuid)&&bounded(a.domain,40)&&a.purpose==='DEMO';
 if(['qa.register','report.register','scenario.register','model.register','registry.register'].includes(body.op)&&keys.length===scopeKeys.length&&scopeValid)return {op:body.op as PoolOperation,args:Object.fromEntries(scopeKeys.map(k=>[k,a[k]])) as CommandArgs};
 if(body.op==='registry.restrict'&&keys.length===10&&scopeValid&&uuid(a.id)&&['reject','suspend','retire'].includes(String(a.decision))&&typeof a.expectedRevision==='number'&&Number.isInteger(a.expectedRevision)&&a.expectedRevision>=0&&a.expectedRevision<=2&&typeof a.cardDigest==='string'&&/^[a-f0-9]{64}$/.test(a.cardDigest)&&typeof a.rationale==='string'&&a.rationale.trim().length>=5&&a.rationale.length<=500)return {op:'registry.restrict',args:a as CommandArgs};
 if(body.op==='resource.read'){
  const required=['assignmentId','schoolId','periodId','publicationVersion','domain','purpose','metric','definitionVersion','dimensions'];
  if(keys.length===required.length&&required.every(k=>own(a,k))&&[a.assignmentId,a.schoolId,a.periodId].every(uuid)&&version(a.publicationVersion)&&version(a.definitionVersion)&&['WORKFORCE','INFRASTRUCTURE','ICT'].includes(String(a.domain))&&bounded(a.purpose,80)&&bounded(a.metric,80)&&bounded(a.dimensions,4096))
   return {op:'resource.read',args:Object.fromEntries(required.map(k=>[k,a[k]])) as CommandArgs};
 }
 throw new BadRequestException('Unsupported or invalid command');
}
export function makePoolVerifier(issuer:string,audience:string,getKey:JWTVerifyGetKey){
 return async(header:unknown):Promise<VerifiedIdentity>=>{
  try{
   if(typeof header!=='string'||header.length>16384||!header.startsWith('Bearer '))throw Error();
   const {payload}=await jwtVerify(header.slice(7),getKey,{issuer,audience,algorithms:['RS256','ES256'],requiredClaims:['iss','sub','aud','exp']});
   if(typeof payload.iss!=='string'||!payload.sub||!Number.isSafeInteger(payload.exp)||!Array.isArray(payload.amr)||!payload.amr.includes('mfa'))throw Error();
   return {issuer:payload.iss,subject:payload.sub,expiresAt:payload.exp!};
  }catch{throw new UnauthorizedException('Unauthorized');}
 };
}
@Controller('isolated')
class IsolatedController{
 constructor(@Inject(GATEWAY) private readonly gateway:Gateway){}
 @Post('commands') async command(@Headers('authorization') header:unknown,@Body() body:unknown){
  const identity=await this.gateway.verify(header);
  const {op,args}=parsePoolCommand(body);
  try{return {result:await this.gateway.execute(identity,op,args),synthetic:true,productionEnabled:false};}
  catch(e:unknown){
   const err=e as {code?:string;meta?:{code?:string}};
   if(err.code==='P2010'&&err.meta?.code==='42501')throw new ForbiddenException('Not authorised');
   throw new ServiceUnavailableException('Command unavailable');
  }
 }
}
@Module({})
export class IsolatedModule{
 static configure(gateway:Gateway):DynamicModule{return {module:IsolatedModule,controllers:[IsolatedController],providers:[{provide:GATEWAY,useValue:gateway}]};}
}
