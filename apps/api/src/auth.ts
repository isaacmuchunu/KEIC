import { Injectable, CanActivate, ExecutionContext, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { Domain, Sensitivity, Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';
export type ActorRequest={actor:string};
@Injectable()
export class AuthGuard implements CanActivate {
 private keys?: ReturnType<typeof createRemoteJWKSet>;
 constructor(private db:PrismaService){}
 async canActivate(ctx:ExecutionContext){
  const req=ctx.switchToHttp().getRequest();
  const h=req.headers.authorization, issuer=process.env.OIDC_ISSUER,audience=process.env.OIDC_AUDIENCE,jwks=process.env.OIDC_JWKS_URL;
  if(typeof h!=='string'||!h.startsWith('Bearer ')||!issuer||!audience||!jwks)throw new UnauthorizedException();
  let subject:string;
  try{
   const issuerUrl=new URL(issuer),jwksUrl=new URL(jwks);
   if([issuerUrl,jwksUrl].some(u=>u.protocol!=='https:'||u.username||u.password||u.hash||u.search))throw Error();
   this.keys??=createRemoteJWKSet(jwksUrl,{timeoutDuration:5000});
   const {payload}=await jwtVerify(h.slice(7),this.keys,{issuer,audience,algorithms:['RS256','ES256'],requiredClaims:['sub','exp']});
   if(!payload.sub)throw Error();
   if(!issuer.startsWith('https://')||!jwks.startsWith('https://'))throw Error();
   // Fail closed for privileged operations until approved IdP MFA claim contract exists.
   if((process.env.NODE_ENV==='production'||process.env.OIDC_REQUIRE_MFA==='true')&&(!Array.isArray(payload.amr)||!payload.amr.includes('mfa')))throw Error();
   subject=payload.sub;
  }catch{throw new UnauthorizedException();}
  const principal=await this.db.principal.findUnique({where:{issuer_subject:{issuer,subject}}});
  if(!principal?.active)throw new ForbiddenException();
  req.actor=principal.id;return true;
 }
}
const active=(at:Date)=>({validFrom:{lte:at},OR:[{validUntil:null},{validUntil:{gt:at}}]});
@Injectable()
export class AccessService {
 constructor(private db:PrismaService){}
 async descendants(root:string,scheme:string,at:Date,db:Prisma.TransactionClient=this.db):Promise<string[]>{
  const links=await db.jurisdictionRelationship.findMany({where:{authorityScheme:scheme,...active(at)},select:{parentId:true,childId:true}});
  const seen=new Set<string>(),queue=[root];
  while(queue.length){const id=queue.pop()!;if(seen.has(id))continue;seen.add(id);for(const link of links)if(link.parentId===id)queue.push(link.childId);}
  return [...seen];
 }
 async resolve(actor:string,domain:Domain,permission:string,purpose:string,sensitivity:Sensitivity=Sensitivity.INTERNAL,db:Prisma.TransactionClient=this.db){
  const now=new Date();
  const assignments=await db.roleAssignment.findMany({where:{principalId:actor,principal:{active:true},revokedAt:null,...active(now),role:{permissions:{some:{permission:{code:permission}}}},entitlements:{some:{domain,purpose,sensitivity}}},include:{organisation:true,role:true,receivedDelegations:true}});
  const jurisdictions=new Set<string>(),institutions=new Set<string>();
  const scopes:{scheme:string;ids:string[]}[]=[];
  for(const a of assignments){
   if(a.role.organisationId!==a.organisationId)continue;
   // Delegation is deliberately disabled until scope-subset and revocation logic is implemented.
   if(a.receivedDelegations.length)continue;
   if(['TSC','DEMO-TSC'].includes(a.organisation.code)&&domain!==Domain.WORKFORCE)continue;
   if(a.institutionId&&!a.jurisdictionId){institutions.add(a.institutionId);continue;}
   if(!a.jurisdictionId||a.institutionId)continue;
   const ids=await this.descendants(a.jurisdictionId,a.authorityScheme,now,db);
   scopes.push({scheme:a.authorityScheme,ids});ids.forEach(id=>jurisdictions.add(id));
   const members=await db.institutionJurisdictionMembership.findMany({where:{authorityScheme:a.authorityScheme,jurisdictionId:{in:ids},...active(now)},select:{institutionId:true}});
   members.forEach(m=>institutions.add(m.institutionId));
  }
  if(!jurisdictions.size&&!institutions.size)throw new ForbiddenException();
  return {jurisdictionIds:[...jurisdictions],institutionIds:[...institutions],scopes};
 }
 async audit(actor:string,action:string,target:string,detail:Record<string,string>){await this.db.auditEvent.create({data:{actor,action,target,detail}});}
}
