// Synthetic scenario fixtures for scoped master reconciliation integration only.
module.exports=async db=>{
 const from=new Date('2026-01-01'),school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-001'}}),other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCHOOL-002'}}),sub=await db.jurisdiction.findUniqueOrThrow({where:{code:'DEMO-KIKUYU'}}),period=await db.academicPeriod.findUniqueOrThrow({where:{code:'DEMO-2026-T1'}}),org=await db.organisation.findUniqueOrThrow({where:{code:'DEMO-MOE'}}),source=await db.dataSource.findUniqueOrThrow({where:{code:'DEMO-KEMIS'}});
 const role=await db.accessRole.create({data:{organisationId:org.id,code:'DEMO-MASTER-REVIEW',name:'Synthetic master review'}});
 for(const code of ['import:read','import:create','registry:read','admin:registry']){const p=await db.permission.upsert({where:{code},update:{},create:{code,description:code}});await db.rolePermission.create({data:{roleId:role.id,permissionId:p.id}});}
 const actor=await db.principal.create({data:{subject:'demo-e14-master-review',issuer:'https://keic.invalid/test'}});
 const assignment=await db.roleAssignment.create({data:{principalId:actor.id,roleId:role.id,organisationId:org.id,jurisdictionId:sub.id,authorityScheme:'DEMO',validFrom:from,grantedBy:'fixture',entitlements:{create:{domain:'LEARNERS',purpose:'DEMO',sensitivity:'INTERNAL'}}}});
 await db.institutionIdentifier.create({data:{institutionId:school.id,source:'KEMIS',externalCode:'SYNTHETIC-KEMIS-001',validFrom:from}});
 const contract=await db.sourceContract.create({data:{sourceId:source.id,version:1,schema:{registryTemplate:'SCHOOL_MASTER_V1',kinds:[]},fieldClassification:{},precedence:1,approvedBy:'fixture',validFrom:from}});
 const levels=(await db.institutionLevel.findMany({where:{institutionId:school.id,validFrom:{lte:new Date('2026-02-01')},OR:[{validUntil:null},{validUntil:{gt:new Date('2026-02-01')}}]}})).map(x=>x.level).sort().join('|');
 const csv=['institutionCode,observedAt,institutionName,educationSubCountyCode,levels','SYNTHETIC-KEMIS-001,2026-02-01T00:00:00Z,'+school.name+','+sub.code+','+levels,'UNMAPPED-SYNTHETIC-002,2026-02-01T00:00:00Z,Unmapped synthetic school,'+sub.code+',SENIOR'].join('\r\n');
 return {school,other,actor,assignment,source,contract,period,sub,csv};
};
