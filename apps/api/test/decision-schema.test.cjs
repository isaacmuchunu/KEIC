const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const schema=fs.readFileSync(path.join(__dirname,'../prisma/schema.prisma'),'utf8');
const sql=fs.readFileSync(path.join(__dirname,'../prisma/constraints/decision-support.sql'),'utf8');
test('decision support schema contracts',()=>{for(const name of ['RiskRule','RiskRuleVersion','RiskEvaluation','RiskCase','RiskCaseTransition','Intervention','InterventionProposal','InterventionDecision','InterventionTransition','InterventionTask','InterventionEvidence','OutcomeVerification','NotificationRecord','OutboxEvent','EventReceipt'])assert.ok(schema.includes('model '+name+' {'));});
test('active case dedup and same-intervention task proposal constraint',()=>{assert.match(sql,/CREATE UNIQUE INDEX "RiskCase_active_fingerprint_key"/);assert.match(sql,/task_proposal_same_intervention/);});
