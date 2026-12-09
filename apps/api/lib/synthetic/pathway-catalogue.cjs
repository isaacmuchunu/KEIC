// Non-operational curriculum and contract fixtures. Never import into production application code.
module.exports=async function seedPathways(tx,curriculum,from){
 const subjects=[['DEMO-MATH','Demonstration mathematics'],['DEMO-PHYSICS','Demonstration physics'],['DEMO-CHEMISTRY','Demonstration chemistry'],['DEMO-HISTORY','Demonstration history'],['DEMO-GEOGRAPHY','Demonstration geography'],['DEMO-BUSINESS','Demonstration business'],['DEMO-MUSIC','Demonstration music'],['DEMO-ART','Demonstration fine art'],['DEMO-SPORT','Demonstration sport']];
 for(const [code,name] of subjects)await tx.learningAreaReference.upsert({where:{curriculumId_code:{curriculumId:curriculum.id,code}},update:{},create:{curriculumId:curriculum.id,code,name}});
 for(const [code,name,combination,track,codes] of [
 ['STEM','Science, Technology, Engineering and Mathematics','DEMO-STEM-01','DEMO-SCIENCES',['DEMO-MATH','DEMO-PHYSICS','DEMO-CHEMISTRY']],
 ['SOCIAL_SCIENCES','Social Sciences','DEMO-SOC-01','DEMO-HUMANITIES',['DEMO-HISTORY','DEMO-GEOGRAPHY','DEMO-BUSINESS']],
 ['ARTS_SPORTS','Arts and Sports Science','DEMO-ART-01','DEMO-ARTS',['DEMO-MUSIC','DEMO-ART','DEMO-SPORT']]
 ]){
  await tx.seniorPathwayReference.upsert({where:{curriculumId_code:{curriculumId:curriculum.id,code}},update:{},create:{curriculumId:curriculum.id,code,name}});
  const existing=await tx.seniorCombinationReference.findUnique({where:{curriculumId_code:{curriculumId:curriculum.id,code:combination}}});
  if(!existing)await tx.seniorCombinationReference.create({data:{curriculumId:curriculum.id,pathwayCode:code,code:combination,track,subjectCodes:codes,sourceRef:'Synthetic demonstration; not an official approved combination'}});
 }
 const source=await tx.dataSource.upsert({where:{code:'DEMO-PATHWAY-RETURN'},update:{},create:{code:'DEMO-PATHWAY-RETURN',name:'Synthetic pathway aggregate return',ownerRef:'DEMO-MOE',sensitivity:'INTERNAL',allowedPurposes:['DEMO'],domains:['LEARNERS'],usageTerms:'Synthetic demonstration only',enabled:true,intakeChannel:'HOI',submitterOrgCode:'DEMO-MOE',refreshHours:720}});
 const text={type:'string',maxLength:80},number={type:'integer',minimum:0,maximum:2147483647,nullable:true};
 const properties={recordType:{type:'string',enum:['DEMAND','OFFER']},gradeCode:{type:'string',enum:['G9','G10','G11','G12']},pathwayCode:{type:'string',enum:['STEM','SOCIAL_SCIENCES','ARTS_SPORTS']},combinationCode:text,...Object.fromEntries(['demand','confirmed','unresolved','capacity','enrolled','teacherRequired','teacherDeployed','roomRequired','roomReady'].map(k=>[k,number]))};
 await tx.sourceContract.upsert({where:{sourceId_version:{sourceId:source.id,version:1}},update:{},create:{sourceId:source.id,version:1,precedence:1,approvedBy:'fixture',validFrom:from,fieldClassification:{},schema:{kinds:['PATHWAY'],payloadSchemas:{PATHWAY:{additionalProperties:false,required:Object.keys(properties),properties}}}}});
};
