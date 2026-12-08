import {ArgumentsHost,Catch,ExceptionFilter,HttpException,Injectable} from '@nestjs/common';
import {PrismaService} from './prisma.service';
@Catch()
@Injectable()
export class SecurityAuditFilter implements ExceptionFilter {
 constructor(private db:PrismaService){}
 async catch(error:unknown,host:ArgumentsHost){
 const ctx=host.switchToHttp(),req=ctx.getRequest(),res=ctx.getResponse();
 const status=error instanceof HttpException?error.getStatus():500;
 if(status===401||status===403||status===404){
 try{await this.db.auditEvent.create({data:{actor:req.actor??'anonymous',action:'request.denied',target:String(req.route?.path??'unmatched'),detail:{status,method:String(req.method)}}});}catch{res.status(503).json({statusCode:503,message:'Security audit unavailable'});return;}
 }
 res.status(status).json({statusCode:status,message:status===500?'Internal server error':status===401?'Unauthorized':status===403?'Forbidden':status===404?'Not found':error instanceof HttpException?error.message:'Request failed'});
 }
}
