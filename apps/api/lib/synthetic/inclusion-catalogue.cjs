// Closed synthetic source contracts. These are not government-approved sources.
module.exports=async function seedInclusion(tx,from){
 const num={type:'integer',minimum:0,maximum:2147483647};
 const defs=[
 ['INCLUSION','LEARNERS',{level:{type:'string',enum:['PRE_PRIMARY','PRIMARY','JUNIOR','SENIOR','SNE']},gradeCode:{type:'string',enum:['PP1','PP2',...Array.from({length:12},(_,i)=>'G'+(i+1)),'SNE_FOUNDATION','SNE_INTERMEDIATE','SNE_PREVOCATIONAL','SNE_VOCATIONAL']},provisionMode:{type:'string',enum:['MAINSTREAM','STAGE_BASED']},enrolled:num,supportRequired:num,supportPlanned:num,supportReceived:num}],
 ['INCLUSION_ACCESS','INFRASTRUCTURE',{categoryCode:{type:'string',enum:['ENTRANCE','ROUTE','CLASSROOM','SANITATION','EMERGENCY_EGRESS']},required:num,assessed:num,accessible:num}],
 ['INCLUSION_DEVICE','ICT',{categoryCode:{type:'string',enum:['MOBILITY','VISION','HEARING','COMMUNICATION','ADAPTIVE_LEARNING']},required:num,available:num,functional:num}],
 ['INCLUSION_STAFF','WORKFORCE',{categoryCode:{type:'string',enum:['SPECIALIST_TEACHER','LEARNER_SUPPORT','COMMUNICATION_SUPPORT']},required:num,deployed:num}]
 ];
 for(const [kind,domain,properties] of defs){
  const code='DEMO-'+kind+'-RETURN';
  const source=await tx.dataSource.upsert({where:{code},update:{},create:{code,name:'Synthetic '+kind.toLowerCase().replaceAll('_',' ')+' aggregate return',ownerRef:'DEMO-MOE',sensitivity:'INTERNAL',allowedPurposes:['DEMO'],domains:[domain],usageTerms:'Synthetic only; no diagnoses or identifiers',enabled:true,intakeChannel:'HOI',submitterOrgCode:'DEMO-MOE',refreshHours:720}});
  await tx.sourceContract.upsert({where:{sourceId_version:{sourceId:source.id,version:1}},update:{},create:{sourceId:source.id,version:1,precedence:1,approvedBy:'fixture',validFrom:from,fieldClassification:{},schema:{kinds:[kind],payloadSchemas:{[kind]:{additionalProperties:false,required:Object.keys(properties),properties}}}}});
 }
};
