// Deliberately synthetic channels; no official partner credentials, contracts or records.
module.exports=async function seedIntake(tx,from){
 const channels=[
 ['DEMO-HOI-RETURN','Synthetic headteacher aggregate return','HOI','DEMO-MOE',null,['LEARNERS'],true],
 ['DEMO-KEMIS','KEMIS integration candidate','AGENCY','DEMO-MOE','KEMIS',['LEARNERS'],false],
 ['DEMO-TSC','TSC integration candidate','AGENCY','DEMO-TSC','TSC',['WORKFORCE'],false],
 ['DEMO-KNEC','KNEC integration candidate','AGENCY','DEMO-KNEC','KNEC',['LEARNING'],false],
 ['DEMO-KICD','KICD reference integration candidate','AGENCY','DEMO-KICD','KICD',['LEARNING'],false],
 ['DEMO-COUNTY-ECDE','County ECDE integration candidate','AGENCY','DEMO-COUNTY','COUNTY_ECDE',['LEARNERS','INFRASTRUCTURE'],false],
 ['DEMO-PARTNER','Other stakeholder integration candidate','AGENCY','DEMO-PARTNER','PARTNER',['INFRASTRUCTURE','ICT'],false]
 ];
 for(const [code,name,intakeChannel,submitterOrgCode,identifierScheme,domains,enabled] of channels){
 const source=await tx.dataSource.upsert({where:{code},update:{},create:{code,name,intakeChannel,submitterOrgCode,identifierScheme,domains,enabled,ownerRef:submitterOrgCode,sensitivity:'INTERNAL',allowedPurposes:['DEMO'],usageTerms:'Synthetic demonstration only; no live integration authority',refreshHours:720}});
 if(intakeChannel==='HOI')await tx.sourceContract.upsert({where:{sourceId_version:{sourceId:source.id,version:1}},update:{},create:{sourceId:source.id,version:1,precedence:1,approvedBy:'fixture',validFrom:from,fieldClassification:{},schema:{kinds:['ENROLMENT'],payloadSchemas:{ENROLMENT:{additionalProperties:false,required:['level','gradeCode','sexCode','count'],properties:{level:{type:'string',enum:['PRE_PRIMARY','PRIMARY','JUNIOR','SENIOR','SNE']},gradeCode:{type:'string',enum:['PP1','PP2',...Array.from({length:12},(_,i)=>'G'+(i+1)),'SNE_FOUNDATION','SNE_INTERMEDIATE','SNE_PREVOCATIONAL','SNE_VOCATIONAL']},sexCode:{type:'string',enum:['M','F','UNKNOWN']},count:{type:'integer',minimum:0,maximum:2147483647}}}}}}});
 }
};
