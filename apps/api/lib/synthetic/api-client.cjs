const {PrismaClient}=require('@prisma/client');
module.exports=function apiClient(){
 if(process.env.KEIC_DISPOSABLE_DB!=='YES'||process.env.KEIC_DISPOSABLE_DB_NAME!=='keic_ci'||!process.env.KEIC_API_DB_PASSWORD)throw Error('Restricted disposable integration identity required');
 const u=new URL(process.env.DATABASE_URL);u.username='keic_api_synthetic';u.password=process.env.KEIC_API_DB_PASSWORD;u.searchParams.set('connection_limit','4');
 return new PrismaClient({datasourceUrl:u.href});
};
