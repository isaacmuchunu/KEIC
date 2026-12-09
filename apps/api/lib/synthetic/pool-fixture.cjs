// Reuse the governed synthetic reporting fixtures; no real user data.
module.exports=async function poolFixture(db){
 const author=await db.principal.findUniqueOrThrow({where:{subject:'demo-hoi-001'}});
 const reviewer=await db.principal.findUniqueOrThrow({where:{subject:'demo-e07-reviewer'}});
 const batch=await db.importBatch.findFirstOrThrow({where:{submittedBy:author.id}});
 const otherBatch=await db.importBatch.findFirstOrThrow({where:{submittedBy:{not:author.id}}}).catch(()=>null);
 const school=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCENARIO-SCHOOL-0'}});
 const other=await db.institution.findUniqueOrThrow({where:{code:'DEMO-SCENARIO-SCHOOL-1'}});
 const assignment=await db.roleAssignment.findFirstOrThrow({where:{principalId:author.id,institutionId:school.id,entitlements:{some:{domain:'WORKFORCE',purpose:'DEMO',sensitivity:'INTERNAL'}}}});
 const snapshot=await db.analyticalSnapshot.findFirstOrThrow({where:{institutionId:school.id,definition:{code:'teacher_coverage'},purpose:'DEMO'},include:{definition:true,publication:true},orderBy:{calculatedAt:'desc'}});
 const note=async recipientId=>db.notificationRecord.create({data:{recipientId,eventKey:'pool-test-'+recipientId,channel:'IN_APP',templateCode:'SYNTHETIC_POOL_TEST',safePayload:{},state:'DELIVERED',deliveredAt:new Date()}});
 const ownNote=await note(author.id),otherNote=await note(reviewer.id);
 return {author,reviewer,batch,otherBatch,school,other,assignment,snapshot,ownNote,otherNote};
};
