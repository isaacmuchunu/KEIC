import { Injectable, CanActivate, ExecutionContext, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { Domain } from '@prisma/client';
import { PrismaService } from './prisma.service';
@Injectable()
export class AuthGuard implements CanActivate {
  private keys?: ReturnType<typeof createRemoteJWKSet>;
  constructor(private db: PrismaService) {}
  async canActivate(ctx: ExecutionContext) {
    const req=ctx.switchToHttp().getRequest();
    const header=req.headers.authorization;
    if(typeof header!=='string'||!header.startsWith('Bearer ')||!process.env.OIDC_ISSUER||!process.env.OIDC_AUDIENCE||!process.env.OIDC_JWKS_URL) throw new UnauthorizedException();
    let sub: string | undefined;
    try {
      this.keys ??= createRemoteJWKSet(new URL(process.env.OIDC_JWKS_URL));
      const {payload}=await jwtVerify(header.slice(7),this.keys,{issuer:process.env.OIDC_ISSUER,audience:process.env.OIDC_AUDIENCE,algorithms:['RS256','ES256'],requiredClaims:['sub','exp']});
      sub=payload.sub;
    } catch { throw new UnauthorizedException(); }
    const principal=await this.db.principal.findUnique({where:{subject:sub}});
    if(!principal?.active) throw new ForbiddenException();
    req.actor=principal.id;
    return true;
  }
}
@Injectable()
export class AccessService {
  constructor(private db: PrismaService){}
  async descendants(root:string):Promise<string[]> {
    const all=await this.db.jurisdiction.findMany({select:{id:true,parentId:true}});
    const seen=new Set<string>(), queue=[root];
    while(queue.length){const id=queue.pop()!;if(seen.has(id))continue;seen.add(id);for(const x of all)if(x.parentId===id)queue.push(x.id);}
    return [...seen];
  }
  async scope(actor:string, domain:Domain, permission:string, purpose:string){
    const now=new Date();
    const grants=await this.db.grant.findMany({where:{principalId:actor,domain,permission,purpose,validFrom:{lte:now},OR:[{validUntil:null},{validUntil:{gt:now}}]},include:{organisation:true}});
    const ids=new Set<string>();
    for(const g of grants){
      // TSC is restricted to its workforce mandate even if a grant is misconfigured.
      if(g.organisation.code==='TSC'&&domain!==Domain.WORKFORCE)continue;
      for(const id of await this.descendants(g.jurisdictionId))ids.add(id);
    }
    if(!ids.size)throw new ForbiddenException();
    return [...ids];
  }
}
