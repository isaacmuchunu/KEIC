// Illustrative prerequisite graph, not official KICD curriculum evidence.
module.exports=async function seedCompetencyGraph(tx,curriculum,from){
 const key={curriculumId:curriculum.id,gradeCode:'G1',learningAreaCode:'DEMO-MATH',assessmentCode:'DEMO-ASSESSMENT',instrumentVersion:'V1',version:1};
 const existing=await tx.competencyGraphReference.findFirst({where:key});
 if(!existing)await tx.competencyGraphReference.create({data:{...key,sourceRef:'Synthetic mathematics prerequisite demonstration; not approved curriculum',graph:{nodes:[{code:'DEMO-COUNT',label:'Counting',prerequisites:[]},{code:'DEMO-ADD',label:'Addition',prerequisites:['DEMO-COUNT']},{code:'DEMO-PROBLEM',label:'Simple word problems',prerequisites:['DEMO-ADD']}]}}});
 const source=await tx.dataSource.upsert({where:{code:'DEMO-COMPETENCY-RETURN'},update:{},create:{code:'DEMO-COMPETENCY-RETURN',name:'Synthetic competency aggregate returns',ownerRef:'DEMO-MOE',sensitivity:'INTERNAL',allowedPurposes:['DEMO'],domains:['LEARNING'],usageTerms:'Synthetic only; aggregate assessment cells',enabled:true,intakeChannel:'HOI',submitterOrgCode:'DEMO-MOE',refreshHours:720}});
 const str={type:'string',maxLength:80},num={type:'integer',minimum:0,maximum:2147483647};
 const properties={assessmentCode:str,instrumentVersion:str,gradeCode:str,learningAreaCode:str,competencyCode:str,assessed:num,attained:num};
 await tx.sourceContract.upsert({where:{sourceId_version:{sourceId:source.id,version:1}},update:{},create:{sourceId:source.id,version:1,precedence:1,approvedBy:'fixture',validFrom:from,fieldClassification:{},schema:{kinds:['COMPETENCY'],payloadSchemas:{COMPETENCY:{additionalProperties:false,required:Object.keys(properties),properties}}}}});
};
