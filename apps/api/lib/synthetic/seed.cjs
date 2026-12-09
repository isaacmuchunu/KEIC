require('dotenv').config();
const {PrismaClient}=require('@prisma/client');
const db=new PrismaClient();
const counties=['Mombasa','Kwale','Kilifi','Tana River','Lamu','Taita Taveta','Garissa','Wajir','Mandera','Marsabit','Isiolo','Meru','Tharaka Nithi','Embu','Kitui','Machakos','Makueni','Nyandarua','Nyeri','Kirinyaga','Muranga','Kiambu','Turkana','West Pokot','Samburu','Trans Nzoia','Uasin Gishu','Elgeyo Marakwet','Nandi','Baringo','Laikipia','Nakuru','Narok','Kajiado','Kericho','Bomet','Kakamega','Vihiga','Bungoma','Busia','Siaya','Kisumu','Homa Bay','Migori','Kisii','Nyamira','Nairobi'];
(async()=>{if(process.env.NODE_ENV==='production'||process.env.KEIC_DISPOSABLE_DB!=='YES')throw Error('Disposable database only');
 const {assertDevelopmentRuntime,isHostedDev}=require('../../dist/domain/runtime-boundary');
 assertDevelopmentRuntime(process.env);
 if(isHostedDev(process.env))await require('../../dist/domain/hosted-dev').assertHostedDevDatabase(db,process.env);
 await db.$transaction(async tx=>{
 const root=await tx.jurisdiction.upsert({where:{code:'DEMO-KE'},update:{},create:{code:'DEMO-KE',name:'Kenya (synthetic registry)',tier:'NATIONAL'}});
 const from=new Date('2026-01-01T00:00:00Z');
 let kiambu;
 for(const [i,name] of counties.entries()){
 const c=await tx.jurisdiction.upsert({where:{code:'DEMO-COUNTY-'+String(i+1).padStart(2,'0')},update:{},create:{code:'DEMO-COUNTY-'+String(i+1).padStart(2,'0'),name,tier:'COUNTY',parentId:root.id}});
 await tx.jurisdictionRelationship.upsert({where:{childId_authorityScheme_validFrom:{childId:c.id,authorityScheme:'DEMO',validFrom:from}},update:{},create:{parentId:root.id,childId:c.id,authorityScheme:'DEMO',validFrom:from,sourceRef:'synthetic fixture'}});
 if(name==='Kiambu')kiambu=c;
 }
 const sub=await tx.jurisdiction.upsert({where:{code:'DEMO-KIKUYU'},update:{},create:{code:'DEMO-KIKUYU',name:'Kikuyu (demo)',tier:'SUBCOUNTY',parentId:kiambu.id}});
 await tx.jurisdictionRelationship.upsert({where:{childId_authorityScheme_validFrom:{childId:sub.id,authorityScheme:'DEMO',validFrom:from}},update:{},create:{parentId:kiambu.id,childId:sub.id,authorityScheme:'DEMO',validFrom:from,sourceRef:'synthetic fixture'}});
 const school=await tx.institution.upsert({where:{code:'DEMO-SCHOOL-001'},update:{},create:{code:'DEMO-SCHOOL-001',name:'Demonstration school 001',jurisdictionId:sub.id,level:'PRIMARY'}});
 await tx.institutionJurisdictionMembership.upsert({where:{institutionId_authorityScheme_validFrom:{institutionId:school.id,authorityScheme:'DEMO',validFrom:from}},update:{},create:{institutionId:school.id,jurisdictionId:sub.id,authorityScheme:'DEMO',sourceRef:'synthetic fixture',validFrom:from}});
 for(const level of ['PRIMARY','JUNIOR'])await tx.institutionLevel.upsert({where:{institutionId_level_validFrom:{institutionId:school.id,level,validFrom:from}},update:{},create:{institutionId:school.id,level,validFrom:from}});
 const curriculum=await tx.curriculumVersion.upsert({where:{code:'DEMO-CBE'},update:{},create:{code:'DEMO-CBE',name:'Synthetic curriculum reference',sourceRef:'synthetic fixture',validFrom:from}});
 for(const [i,code] of ['PP1','PP2',...Array.from({length:12},(_,i)=>'G'+(i+1))].entries())await tx.gradeReference.upsert({where:{curriculumId_code:{curriculumId:curriculum.id,code}},update:{},create:{curriculumId:curriculum.id,code,sequence:i+1,level:i<2?'PRE_PRIMARY':i<8?'PRIMARY':i<11?'JUNIOR':'SENIOR'}});
 for(const [i,code] of ['SNE_FOUNDATION','SNE_INTERMEDIATE','SNE_PREVOCATIONAL','SNE_VOCATIONAL'].entries())await tx.gradeReference.upsert({where:{curriculumId_code:{curriculumId:curriculum.id,code}},update:{},create:{curriculumId:curriculum.id,code,sequence:15+i,level:'SNE'}});
 await tx.academicPeriod.upsert({where:{code:'DEMO-2026-T1'},update:{},create:{code:'DEMO-2026-T1',year:2026,term:1,startsAt:from,endsAt:new Date('2026-04-01T00:00:00Z'),curriculumId:curriculum.id}});
 const second=await tx.institution.upsert({where:{code:'DEMO-SCHOOL-002'},update:{},create:{code:'DEMO-SCHOOL-002',name:'Demonstration school 002',jurisdictionId:sub.id,level:'PRIMARY'}});
 await tx.institutionJurisdictionMembership.upsert({where:{institutionId_authorityScheme_validFrom:{institutionId:second.id,authorityScheme:'DEMO',validFrom:from}},update:{},create:{institutionId:second.id,jurisdictionId:sub.id,authorityScheme:'DEMO',sourceRef:'synthetic fixture',validFrom:from}});
 await tx.institutionLevel.upsert({where:{institutionId_level_validFrom:{institutionId:second.id,level:'PRIMARY',validFrom:from}},update:{},create:{institutionId:second.id,level:'PRIMARY',validFrom:from}});
 const org=await tx.organisation.upsert({where:{code:'DEMO-MOE'},update:{},create:{code:'DEMO-MOE',name:'Synthetic ministry'}});
 const role=await tx.accessRole.upsert({where:{organisationId_code_version:{organisationId:org.id,code:'DEMO-HOI',version:1}},update:{},create:{organisationId:org.id,code:'DEMO-HOI',name:'Synthetic institution officer'}});
 for(const code of ['registry:read','academic:read','source:read','import:create','import:read','import:validate']){
 const p=await tx.permission.upsert({where:{code},update:{},create:{code,description:code}});
 await tx.rolePermission.upsert({where:{roleId_permissionId:{roleId:role.id,permissionId:p.id}},update:{},create:{roleId:role.id,permissionId:p.id}});
 }
 const principal=await tx.principal.upsert({where:{subject:'demo-hoi-001'},update:{},create:{subject:'demo-hoi-001',issuer:'https://keic.invalid/test',active:true}});
 let a=await tx.roleAssignment.findFirst({where:{principalId:principal.id,roleId:role.id,institutionId:school.id}});
 if(!a)a=await tx.roleAssignment.create({data:{principalId:principal.id,organisationId:org.id,roleId:role.id,institutionId:school.id,authorityScheme:'DEMO',validFrom:from,grantedBy:'fixture'}});
 await tx.domainEntitlement.upsert({where:{assignmentId_domain_purpose_sensitivity:{assignmentId:a.id,domain:'LEARNERS',purpose:'DEMO',sensitivity:'INTERNAL'}},update:{},create:{assignmentId:a.id,domain:'LEARNERS',purpose:'DEMO',sensitivity:'INTERNAL'}});
 const source=await tx.dataSource.upsert({where:{code:'DEMO-ENROLMENT'},update:{},create:{code:'DEMO-ENROLMENT',name:'Synthetic enrolment',ownerRef:'fixture',sensitivity:'INTERNAL',allowedPurposes:['DEMO'],domains:['LEARNERS'],usageTerms:'Synthetic only',enabled:true}});
 await tx.sourceContract.upsert({where:{sourceId_version:{sourceId:source.id,version:1}},update:{},create:{sourceId:source.id,version:1,schema:{kinds:['ENROLMENT'],payloadSchemas:{ENROLMENT:{additionalProperties:false,required:['level','gradeCode','sexCode','count'],properties:{level:{type:'string',enum:['PRIMARY','JUNIOR']},gradeCode:{type:'string',enum:['G1','G2','G3','G4','G5','G6','G7','G8','G9']},sexCode:{type:'string',enum:['M','F','UNKNOWN']},count:{type:'integer',minimum:0,maximum:100000}}}}},fieldClassification:{},precedence:1,approvedBy:'fixture',validFrom:from}});
 await require('./source-catalogue.cjs')(tx,from);
 await require('./pathway-catalogue.cjs')(tx,curriculum,from);
 await require('./inclusion-catalogue.cjs')(tx,from);
 await require('./competency-graph.cjs')(tx,curriculum,from);
 },{timeout:120000,maxWait:10000});console.log('Synthetic registry and non-login authorization fixture seeded.');
})().catch(()=>{console.error('Synthetic seed failed');process.exitCode=1;}).finally(()=>db.$disconnect());
