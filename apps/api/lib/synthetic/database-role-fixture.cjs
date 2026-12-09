// Synthetic integration fixture lookup only. Never seeds real records or credentials.
module.exports=async function findResourceFixture(db,worker){
 const {materialise}=require('../../dist/worker/materialise');
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCENARIO-SCHOOL-0'}});
 const other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCENARIO-SCHOOL-1'}});
 const principal=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}});
 const assignment=await db.roleAssignment.findFirstOrThrow({where:{principalId:principal.id,institutionId:school.id,entitlements:{some:{domain:'WORKFORCE',purpose:'DEMO',sensitivity:'INTERNAL'}}}});
 const geo=await db.roleAssignment.findFirstOrThrow({where:{principalId:principal.id,role:{code:'DEMO-SCENARIO-AUTHOR'}}});
 const outside=await db.roleAssignment.findFirstOrThrow({where:{role:{code:'DEMO-SCENARIO-OUTSIDE'}}});
 const batch=await db.importBatch.findFirstOrThrow({where:{source:{code:'DEMO-SCENARIO-WORKFORCE'},state:'PUBLISHED'}});
 const event=await db.outboxEvent.findFirstOrThrow({where:{eventType:'snapshot.published',payload:{path:['batchId'],equals:batch.id}}});
 await worker.$transaction(tx=>materialise(tx,event),{timeout:90000});
 const row=await db.analyticalSnapshot.findFirstOrThrow({where:{institutionId:school.id,publicationId:event.aggregateId,definition:{code:'teacher_coverage'},dimensionKey:'{"measureUnit":"HEADCOUNT","staffCategory":"ALL"}'},include:{publication:true,definition:true}});
 return {school,other,principal,assignment,geo,outside,row};
};
